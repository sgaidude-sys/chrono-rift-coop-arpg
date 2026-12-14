/* =============================================================================
 * Chrono-Rift — Crafting: salvage gear into materials, craft exactly what you need
 *
 *  Why: between levels 4 and 10 there is no big story beat, and gear that is not an upgrade was only
 *  ever sold. Salvaging turns every drop into progress toward a piece you choose.
 *
 *  • MATERIALS (saved per hero in mmoState.craft.mats):
 *      🔩 Iron Scraps · ✨ Arcane Dust · 🔮 Void Essence · 🌟 Starforged Core
 *  • SALVAGE (bag screen): a 🔨 button on every bag item, and "Salvage Junk" next to "Sell Junk".
 *    Epic and better ask for a second tap. Chrono gear cannot be salvaged.
 *  • THE CRAFTING BENCH (Kaelen's forge):
 *      – CRAFT: pick the slot and, if you like, one bonus that is guaranteed; Rare, Epic or
 *        Legendary (Level 15+). Item level = hero level + 1, made for your class.
 *      – REFORGE: tap one bonus on a piece you wear to reroll it into a different bonus.
 *      – BREW: 3 potions for a few scraps.
 *  Off switch: ?craft=0 (or localStorage cr_craft_off = 1): no bench, no salvage buttons
 *  (materials already earned are kept). window.CR_CRAFT.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  let off = new URLSearchParams(location.search).get('craft') === '0';
  try { if (localStorage.getItem('cr_craft_off') === '1') off = true; } catch (e) { /* storage blocked */ }
  window.CR_CRAFT = { off };
  if (off) return;

  const RAR = {}; (M.RARITIES || []).forEach((r, i) => { RAR[r.id] = Object.assign({ idx: i }, r); });
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MATS = [
    { id: 'scrap', name: 'Iron Scraps', icon: '🔩', col: '#c8ccd6' },
    { id: 'dust', name: 'Arcane Dust', icon: '✨', col: '#4b9eff' },
    { id: 'essence', name: 'Void Essence', icon: '🔮', col: '#b266ff' },
    { id: 'core', name: 'Starforged Core', icon: '🌟', col: '#ff9a2e' }
  ];
  const MAT = {}; MATS.forEach((m) => { MAT[m.id] = m; });
  // what one item breaks into
  const YIELD = {
    common: { scrap: 1 },
    uncommon: { scrap: 2 },
    rare: { scrap: 2, dust: 1 },
    epic: { scrap: 1, dust: 2, essence: 1 },
    legendary: { dust: 3, essence: 2, core: 0.4 },          // fractions: a chance of one more
    mythic: { essence: 3, core: 2 }
  };
  // crafting recipes (gold scales with level)
  const RECIPE = {
    rare: { mats: { scrap: 4, dust: 2 }, gold: (L) => 20 + L * 8, lvl: 1 },
    epic: { mats: { scrap: 6, dust: 4, essence: 2 }, gold: (L) => 60 + L * 20, lvl: 1 },
    legendary: { mats: { dust: 6, essence: 5, core: 1 }, gold: (L) => 200 + L * 40, lvl: 15 }
  };
  const REFORGE = (it, L) => {
    const i = RAR[it.rarity] ? RAR[it.rarity].idx : 0;
    if (i >= 5) return { mats: { core: 1 }, gold: 60 + L * 12 };
    if (i >= 3) return { mats: { essence: 1, dust: 1 }, gold: 30 + L * 8 };
    return { mats: { dust: 2 }, gold: 15 + L * 5 };
  };
  const BREW = { mats: { scrap: 3 }, gold: (L) => 10 + L * 2, n: 3 };

  const CSS = `
  .cr-cb { grid-column: 1 / -1; border-color: rgba(212,175,55,.5) !important; }
  .cr-cb .h { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .cr-cb .h b { font-family: 'Cinzel', serif; color: var(--gold-bright, #ffe29a); font-size: 15px; }
  .cr-cb .mats { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 2px; }
  .cr-cb .mat { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 3px; background: rgba(0,0,0,.3);
    border: 1px solid rgba(255,255,255,.12); font: 700 12px 'Plus Jakarta Sans', Inter, sans-serif; color: #f1ece0; }
  .cr-cb .mat small { font-weight: 600; color: var(--text-muted, #a9a59b); }
  .cr-cb .warn { margin: 6px 0 2px; padding: 7px 9px; border-radius: 3px; background: rgba(255,90,90,.12); border: 1px solid rgba(255,110,110,.45); color: #ffb4b4; font: 600 12px 'Plus Jakarta Sans', sans-serif; line-height: 1.4; }
  .cr-cb .sec { font: 800 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: 1.4px; color: #ffd56b; margin: 10px 0 4px; text-transform: uppercase; }
  .cr-cb .d { font-size: 12px; color: var(--text-muted, #a9a59b); line-height: 1.4; margin-bottom: 4px; }
  .cr-cb .chips { display: flex; flex-wrap: wrap; gap: 5px; }
  .cr-cb .chip { all: unset; cursor: pointer; box-sizing: border-box; min-height: 34px; padding: 6px 10px; border-radius: 3px; font: 600 12px 'Plus Jakarta Sans', Inter, sans-serif;
    color: #e6e1d6; background: rgba(20,24,34,.85); border: 1px solid rgba(154,164,184,.28); display: inline-flex; align-items: center; gap: 5px; }
  .cr-cb .chip:hover { border-color: rgba(212,175,55,.7); }
  .cr-cb .chip.on { border-color: #ffd56b; color: #ffe9b0; background: rgba(90,68,20,.55); box-shadow: 0 0 10px rgba(255,213,107,.25); }
  .cr-cb .chip[disabled] { opacity: .45; cursor: not-allowed; }
  .cr-cb .go { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .cr-cb .go .mini-btn { min-height: 38px; padding: 6px 10px; }
  .cr-cb .row { display: flex; flex-direction: column; gap: 4px; padding: 6px 0; border-top: 1px solid rgba(255,255,255,.07); }
  .cr-cb .row .n { font-size: 12px; font-weight: 700; }
  .cr-cb .row .n small { font-weight: 600; color: var(--text-muted, #a9a59b); }
  .cr-cb .none { font-size: 12px; color: var(--text-muted, #a9a59b); padding: 4px 0; }
  .mmo-bag-item.cr-has-salv { position: relative; }
  .mmo-bag-item .mini-btn { padding-left: 4px !important; padding-right: 4px !important; background-image: none !important; white-space: nowrap; min-width: 0; }
  .mmo-bag-item .cr-salv { position: absolute; top: 6px; right: 6px; z-index: 2; width: 28px; height: 28px; min-width: 0 !important; padding: 0 !important; font-size: 13px !important; line-height: 1; display: inline-flex; align-items: center; justify-content: center; }
  .mmo-bag-item.cr-has-salv .mmo-up { margin-right: 32px; }
  .cr-salv.sure { border-color: #ff8a5c !important; color: #ffc6a8 !important; }
  body.touch-ui .cr-cb .chip { min-height: 40px; font-size: 12.5px; }
  body.touch-ui .mmo-bag-item .cr-salv { width: 34px; height: 34px; }
  body.touch-ui .mmo-bag-item.cr-has-salv .mmo-up { margin-right: 38px; }`;
  const ensureCss = () => {
    if (document.getElementById('cr-craft-css')) return;
    const st = document.createElement('style'); st.id = 'cr-craft-css'; st.textContent = CSS; document.head.appendChild(st);
  };

  const orig = { renderForgeModal: GP.renderForgeModal, renderInventoryModal: GP.renderInventoryModal, itemTooltipHtml: GP.itemTooltipHtml };

  const costHtml = (mats, gold) => Object.keys(mats).map((k) => `${mats[k]}${MAT[k].icon}`).concat(gold ? [`${gold}🪙`] : []).join(' ');

  Object.assign(GP, {
    craftState() {
      const S = this.mmoState; if (!S) return null;
      if (!S.craft) S.craft = { mats: {}, salvaged: 0, crafted: 0, reforged: 0 };
      MATS.forEach((m) => { if (!(S.craft.mats[m.id] >= 0)) S.craft.mats[m.id] = 0; });
      return S.craft;
    },
    craftHas(mats, gold) {
      const C = this.craftState(); if (!C) return false;
      if ((this.player.gold || 0) < (gold || 0)) return false;
      return Object.keys(mats).every((k) => (C.mats[k] || 0) >= mats[k]);
    },
    craftPay(mats, gold) {
      const C = this.craftState();
      Object.keys(mats).forEach((k) => { C.mats[k] -= mats[k]; });
      this.player.gold -= (gold || 0);
    },
    craftNeedMsg(mats, gold) {
      const C = this.craftState() || { mats: {} };
      const miss = Object.keys(mats).filter((k) => (C.mats[k] || 0) < mats[k]).map((k) => `${mats[k] - (C.mats[k] || 0)} more ${MAT[k].icon} ${MAT[k].name}`);
      if ((this.player.gold || 0) < (gold || 0)) miss.push(`${gold - this.player.gold} more 🪙`);
      return miss.length ? `Need ${miss.join(', ')}. Salvage gear in your bag for materials.` : '';
    },
    craftRefresh() {
      this._craftMsg = null;
      if (this.saveMMOState) this.saveMMOState();
      const fm = document.getElementById('forge-modal'); if (fm && fm.classList.contains('active')) this.renderForgeModal();
      const im = document.getElementById('inventory-modal'); if (im && im.classList.contains('active')) this.renderInventoryModal();
    },
    // a warning shown inside the bench, under the button that was tapped (the loot feed sits behind the forge screen)
    craftWarn(where, text) {
      const fm = document.getElementById('forge-modal');
      if (!fm || !fm.classList.contains('active')) { if (this.showLootToast) this.showLootToast(text); return; }
      this._craftMsg = { where, text, t: Date.now() };
      this.renderForgeModal();
      if (this.audio && this.audio.playUIError) this.audio.playUIError();
    },
    craftFlash(text, col) {
      const p = this.player; if (!p) return;
      if (this.vfxSparks) this.vfxSparks(new THREE.Vector3(p.pos.x, 1.2, p.pos.z), 22, { cols: [0xffd56b, 0xff9a2e, 0xffffff], speed: [2.5, 6], life: [0.35, 0.8], grav: 5, width: 0.045, upBias: 0.7 });
      if (this.spawnFloatingText) this.spawnFloatingText(p.pos.clone().add(new THREE.Vector3(0, 2.7, 0)), text, col || '#ffd56b', 16);
      if (this.audio && this.audio.playForge) this.audio.playForge('temper');
      else if (this.audio && this.audio.playLootChime) this.audio.playLootChime();
    },

    // ---- salvage ----
    salvageYield(it) {
      const y = YIELD[it.rarity]; if (!y) return null;
      const out = {};
      Object.keys(y).forEach((k) => {
        let n = Math.floor(y[k]);
        if (Math.random() < y[k] - n) n += 1;
        if (n > 0) out[k] = n;
      });
      if (it.ilvl >= 20 && Object.keys(out).length) { const top = Object.keys(out).pop(); out[top] += 1; }   // late gear gives a little more
      return out;
    },
    salvageOne(it) {
      const C = this.craftState(); const y = this.salvageYield(it); if (!C || !y) return null;
      Object.keys(y).forEach((k) => { C.mats[k] += y[k]; });
      C.salvaged++;
      return y;
    },
    salvageItem(uid, btn) {
      const st = this.mmoState; if (!st) return;
      const idx = st.bag.findIndex((i) => i.uid === uid); if (idx < 0) return;
      const it = st.bag[idx];
      if (!YIELD[it.rarity]) { if (this.showLootToast) this.showLootToast('Chrono gear cannot be salvaged'); return; }
      // epic and better: a second tap confirms
      if (RAR[it.rarity].idx >= 3 && btn && !btn.classList.contains('sure')) {
        btn.classList.add('sure'); btn.textContent = 'Sure?';
        setTimeout(() => { if (btn.isConnected) { btn.classList.remove('sure'); btn.textContent = '🔨'; } }, 2600);
        return;
      }
      st.bag.splice(idx, 1);
      const y = this.salvageOne(it);
      if (this.hideItemTip) this.hideItemTip();
      if (this.showLootToast) this.showLootToast(`🔨 Salvaged ${it.name}: ${costHtml(y, 0)}`);
      if (this.audio && this.audio.playSample) this.audio.playSample('ui_select', 0.8, 0.35);
      this.craftRefresh();
    },
    salvageJunk() {
      const st = this.mmoState; if (!st) return;
      const got = {}; let n = 0;
      st.bag = st.bag.filter((it) => {
        const R = RAR[it.rarity]; if (!R || !YIELD[it.rarity]) return true;
        const wrong = it.clsList && !it.clsList.includes(this.player.classId);
        const junk = R.idx <= 1 || (wrong && R.idx < 3);
        if (!junk || (this.isUpgrade && this.isUpgrade(it))) return true;
        const y = this.salvageOne(it); n++;
        Object.keys(y || {}).forEach((k) => { got[k] = (got[k] || 0) + y[k]; });
        return false;
      });
      if (this.showLootToast) this.showLootToast(n ? `🔨 Salvaged ${n} junk items: ${costHtml(got, 0)}` : 'No junk to salvage (common and uncommon items that are not upgrades)');
      if (n && this.audio && this.audio.playSample) this.audio.playSample('ui_select', 0.8, 0.35);
      this.craftRefresh();
    },

    // ---- craft ----
    craftPick(kind, v) {
      const U = this._craftUi || (this._craftUi = { slot: 'weapon', aff: '' });
      U[kind] = (kind === 'aff' && U.aff === v) ? '' : v;
      this.renderForgeModal();
    },
    craftItem(rarity) {
      const U = this._craftUi || (this._craftUi = { slot: 'weapon', aff: '' });
      const R = RECIPE[rarity]; if (!R || !this.mmoState) return;
      const L = this.player.level, gold = R.gold(L);
      if (L < R.lvl) { this.craftWarn('craft', `Legendary crafting opens at Level ${R.lvl}`); return; }
      if (!this.craftHas(R.mats, gold)) { this.craftWarn('craft', this.craftNeedMsg(R.mats, gold)); return; }
      if (this.mmoState.bag.length >= M.BAG_SIZE) { this.craftWarn('craft', '🎒 Bag is full! Salvage or sell something first.'); return; }
      this.craftPay(R.mats, gold);
      const it = this.generateItem({ ilvl: L + 1, rarity, slot: U.slot, cls: this.player.classId });
      if (U.aff) this.craftForceAffix(it, U.aff);
      it.crafted = true;
      this.craftState().crafted++;
      this.pickupItem(it);
      if (this.audio && this.audio.playVoice) this.audio.playVoice('kaelen_forge', 2);
      this.craftFlash(`⚒️ CRAFTED: ${it.name}`, RAR[rarity].color);
      this.craftRefresh();
    },
    craftAffixValue(it, id) {
      const a = M.AFFIXES.find((x) => x.id === id); if (!a) return 1;
      const R = RAR[it.rarity] || RAR.rare;
      const v = a.roll(it.ilvl);
      return id === 'vit' ? Math.round(v * R.mult) : Math.max(1, Math.round(v * (0.8 + R.idx * 0.12)));
    },
    craftForceAffix(it, id) {
      it.affixes = it.affixes || {};
      if (it.affixes[id] != null) return;
      const keys = Object.keys(it.affixes);
      if (keys.length) delete it.affixes[keys[Math.floor(Math.random() * keys.length)]];
      it.affixes[id] = this.craftAffixValue(it, id);
    },

    // ---- reforge one bonus on a worn piece ----
    craftReforge(slot, affId) {
      const st = this.mmoState; const it = st && st.equip[slot]; if (!it || !it.affixes || it.affixes[affId] == null) return;
      const L = this.player.level, c = REFORGE(it, L);
      if (!this.craftHas(c.mats, c.gold)) { this.craftWarn('reforge', this.craftNeedMsg(c.mats, c.gold)); return; }
      const pool = M.AFFIXES.filter((a) => it.affixes[a.id] == null);
      if (!pool.length) return;
      this.craftPay(c.mats, c.gold);
      const a = pool[Math.floor(Math.random() * pool.length)];
      // keep the order of the bonuses: the new one takes the old one's place
      const out = {}; Object.keys(it.affixes).forEach((k) => { if (k === affId) out[a.id] = this.craftAffixValue(it, a.id); else out[k] = it.affixes[k]; });
      it.affixes = out;
      this.craftState().reforged++;
      if (this.recalcPlayerStats) this.recalcPlayerStats(false);
      if (this.broadcastPlayerState) this.broadcastPlayerState(false);
      this.craftFlash(`↻ ${a.label(out[a.id])}`, '#7ff0a8');
      this.craftRefresh();
    },

    // ---- brew potions ----
    craftBrew() {
      const L = this.player.level, gold = BREW.gold(L);
      if (!this.craftHas(BREW.mats, gold)) { this.craftWarn('brew', this.craftNeedMsg(BREW.mats, gold)); return; }
      this.craftPay(BREW.mats, gold);
      this.player.potions = (this.player.potions || 0) + BREW.n;
      const pc = document.getElementById('potion-count'); if (pc) pc.textContent = this.player.potions;
      this.craftFlash(`🧪 +${BREW.n} potions`, '#ff8aa0');
      this.craftRefresh();
    },

    // ---- the bench at the forge ----
    renderForgeModal() {
      const r = orig.renderForgeModal.apply(this, arguments);
      try {
        const grid = document.getElementById('forge-weapons-grid'); if (!grid || !this.mmoState) return r;
        ensureCss();
        const C = this.craftState(), p = this.player, L = p.level;
        const U = this._craftUi || (this._craftUi = { slot: 'weapon', aff: '' });
        const mats = MATS.map((m) => `<span class="mat" title="${m.name}">${m.icon} ${C.mats[m.id]} <small>${m.name}</small></span>`).join('');
        const slots = M.EQUIP_SLOTS.map((s) => `<button type="button" class="chip${U.slot === s.id ? ' on' : ''}" onclick="window.game.craftPick('slot','${s.id}')">${s.icon} ${esc(s.name)}</button>`).join('');
        const affs = M.AFFIXES.map((a) => `<button type="button" class="chip${U.aff === a.id ? ' on' : ''}" onclick="window.game.craftPick('aff','${a.id}')">${esc(a.label('').replace(/^\+\s*%?\s*/, '').replace(/^\s+/, ''))}</button>`).join('');
        const btns = Object.keys(RECIPE).map((k) => {
          const R = RECIPE[k], g = R.gold(L), lock = L < R.lvl, ok = !lock && this.craftHas(R.mats, g);
          const col = RAR[k].color;
          return `<button class="mini-btn" style="border-color:${col};color:${ok ? col : ''};" ${lock ? 'disabled' : ''} onclick="window.game.craftItem('${k}')">${lock ? `🔒 ${RAR[k].name} · Lv ${R.lvl}` : `${RAR[k].name} — ${costHtml(R.mats, g)}`}</button>`;
        }).join('');
        const worn = M.EQUIP_SLOTS.map((s) => ({ s, it: this.mmoState.equip[s.id] })).filter((o) => o.it && o.it.affixes && Object.keys(o.it.affixes).length);
        const rows = worn.map(({ s, it }) => {
          const c = REFORGE(it, L), ok = this.craftHas(c.mats, c.gold);
          const chips = Object.keys(it.affixes).map((k) => {
            const a = M.AFFIXES.find((x) => x.id === k); if (!a) return '';
            return `<button type="button" class="chip" ${ok ? '' : 'disabled'} onclick="window.game.craftReforge('${s.id}','${k}')">↻ ${esc(a.label(it.affixes[k]))}</button>`;
          }).join('');
          return `<div class="row"><div class="n" style="color:${(RAR[it.rarity] || RAR.common).color};">${esc(it.icon || '')} ${esc(it.name)} <small>· ${esc(s.name)} · reroll ${costHtml(c.mats, c.gold)}</small></div><div class="chips">${chips}</div></div>`;
        }).join('');
        const bg = BREW.gold(L), brewOk = this.craftHas(BREW.mats, bg);
        const W = this._craftMsg && Date.now() - this._craftMsg.t < 8000 ? this._craftMsg : null;
        const warn = (w) => (W && W.where === w ? `<div class="warn">⚠️ ${esc(W.text)}</div>` : '');
        const card = document.createElement('div');
        card.className = 'weapon-card cr-cb';
        card.innerHTML = `<div class="h"><b>⚒️ Crafting Bench</b><span class="d" style="margin:0;">Salvage gear in your bag (🔨) for materials</span></div>
          <div class="mats">${mats}</div>
          <div class="sec">Craft · item level ${L + 1}, made for your class</div>
          <div class="d">1. Pick a slot</div><div class="chips">${slots}</div>
          <div class="d" style="margin-top:6px;">2. Guarantee one bonus (optional)</div><div class="chips">${affs}</div>
          <div class="go">${btns}</div>${warn('craft')}
          <div class="sec">Reforge · reroll one bonus on gear you wear</div>
          ${rows || '<div class="none">Wear gear with bonuses (green stats) to reforge it.</div>'}${warn('reforge')}
          <div class="sec">Brew</div>
          <div class="go"><button class="mini-btn" ${brewOk ? '' : 'style="opacity:.75"'} onclick="window.game.craftBrew()">🧪 Brew ${BREW.n} potions — ${costHtml(BREW.mats, bg)}</button></div>${warn('brew')}`;
        // right after the temper card, before the random forge options
        grid.insertBefore(card, grid.children[1] || null);
      } catch (e) { console.warn('[craft] bench', e); }
      return r;
    },

    // ---- salvage buttons in the bag ----
    renderInventoryModal() {
      const r = orig.renderInventoryModal.apply(this, arguments);
      try {
        const gridEl = document.getElementById('inv-backpack-grid'); if (!gridEl || !this.mmoState) return r;
        ensureCss();
        const tools = gridEl.querySelector('.inv-tools');
        if (tools && !tools.querySelector('.cr-salvjunk')) {
          const sell = [...tools.querySelectorAll('button')].find((b) => /sellJunk/.test(b.getAttribute('onclick') || ''));
          const b = document.createElement('button'); b.className = 'mini-btn cr-salvjunk'; b.textContent = '🔨 Salvage Junk';
          b.title = 'Break common and uncommon items that are not upgrades into crafting materials';
          b.onclick = () => this.salvageJunk();
          if (sell && sell.nextSibling) tools.insertBefore(b, sell.nextSibling); else tools.appendChild(b);
        }
        gridEl.querySelectorAll('.mmo-bag-item').forEach((el) => {
          const sb = [...el.querySelectorAll('button')].find((b) => /sellItem\('/.test(b.getAttribute('onclick') || ''));
          if (!sb || el.querySelector('.cr-salv')) return;
          const uid = (sb.getAttribute('onclick').match(/sellItem\('([^']+)'/) || [])[1]; if (!uid) return;
          const it = this.mmoState.bag.find((i) => i.uid === uid); if (!it || !YIELD[it.rarity]) return;
          const b = document.createElement('button'); b.className = 'mini-btn cr-salv'; b.textContent = '🔨';
          b.title = 'Salvage for materials';
          b.onclick = (ev) => { ev.stopPropagation(); this.salvageItem(uid, b); };
          el.classList.add('cr-has-salv'); el.appendChild(b);
        });
      } catch (e) { console.warn('[craft] bag', e); }
      return r;
    },

    itemTooltipHtml(it) {
      let h = orig.itemTooltipHtml.apply(this, arguments);
      try {
        if (it && YIELD[it.rarity]) {
          const y = YIELD[it.rarity];
          const line = Object.keys(y).map((k) => `${y[k] < 1 ? 'maybe ' : (y[k] % 1 ? '' + Math.floor(y[k]) + '+' : y[k])}${MAT[k].icon}`).join(' ');
          h += `<div style="font-size:11px;color:#c9c2ae;">🔨 Salvages into ${line}</div>`;
        }
        if (it && it.crafted) h += '<div style="font-size:11px;color:#ffd56b;">⚒️ Crafted at Kaelen\'s forge</div>';
      } catch (e) { /* tooltip */ }
      return h;
    }
  });
})();
