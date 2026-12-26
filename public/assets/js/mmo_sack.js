/* =============================================================================
 * Chrono-Rift — the loot sack and the merchant's clear-out
 *
 *  • THE BAG holds only what matters: gear that beats what you wear (and beats the best spare for that
 *    slot), legendary powers you don't own yet, uncollected set pieces, Mythic and Chrono gear, crafted
 *    gear and anything you locked.
 *  • THE SACK takes everything else you pick up. It has its own 120 slots and never sells by itself.
 *  • SELLING happens at a merchant: Kaelen in town, or the quest giver of any zone. One screen sets
 *    Sell / Dismantle / Keep per colour, shows the exact return and clears the lot in one press.
 *  • SAFE: locked pieces, upgrades, new powers, set pieces and Chrono are left out of a clear-out, and
 *    the last clear-out can be bought back until the game is closed.
 *  • FEWER DROPS: monsters stop dropping Common / Uncommon gear you have outgrown. Its worth is added to
 *    the gold instead (see spawnItemDrop in mmo_quiet.js, which asks lootOutgrown).
 *
 *  Save: mmoState.sack = [items], mmoState.sackAct = { rarity: 'sell' | 'break' | 'keep' };
 *        it.lock = locked by the player, it.out = put in the sack by hand (so it may be cleared)
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  const GP = ChronoRiftCoOpGame.prototype, M = window.MMO;
  const SIZE = 120, NEARLY = 100;
  const RAR = {}; (M.RARITIES || []).forEach((r, i) => { RAR[r.id] = Object.assign({ idx: i }, r); });
  const idx = (it) => (it && RAR[it.rarity] ? RAR[it.rarity].idx : 0);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Math.round(n).toLocaleString('en-US');
  const DEF = { common: 'sell', uncommon: 'sell', rare: 'break', epic: 'break', legendary: 'break', mythic: 'keep', chrono: 'keep' };
  const ACT = [['sell', 'Sell'], ['break', 'Dismantle'], ['keep', 'Keep']];
  const craft = () => (window.CR_CRAFT && !window.CR_CRAFT.off ? window.CR_CRAFT : null);
  const canBreak = (it) => !!(craft() && craft().YIELD[it.rarity]);
  const shardsFor = (it) => Math.max(0, idx(it) - 1);
  const active = (id) => !!document.getElementById(id)?.classList.contains('active');
  const orig = {};
  ['pickupItem', 'equipItem', 'renderQuestGiver', 'renderNPCModal'].forEach((k) => { orig[k] = GP[k]; });

  const CSS = `
  .mmo-bag-item { position: relative; }
  .mmo-bag-item .sk-lock { position: absolute; top: 6px; right: 6px; width: 28px; height: 28px; }
  .mmo-bag-item .mmo-up { margin-right: 32px; }
  .sk-lock { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; border-radius: 3px;
    border: 1px solid rgba(255,255,255,.14); background: rgba(8,11,17,.7); color: #8d897e; }
  .sk-lock svg { width: 14px; height: 14px; }
  .sk-lock:hover, .sk-lock:focus-visible { border-color: #d8b45a; color: #f1ece0; }
  .sk-lock.on { border-color: #d8b45a; color: #ffd98a; background: rgba(90,68,20,.6); }
  .sk-note { grid-column: 1 / -1; font: 500 12.5px/1.5 'Plus Jakarta Sans', Inter, sans-serif; color: #bdb7aa; }
  .sk-note b { color: #f1ece0; }
  #cr-sack-modal .modal-box { max-width: 880px; width: min(95vw, 880px); }
  #cr-sack-modal .modal-hero-banner { padding: 2px 4px 12px !important; margin-bottom: 6px; }
  #cr-sack-body { font: 500 13px/1.45 'Plus Jakarta Sans', Inter, sans-serif; color: #e6e1d6; text-align: left; }
  .sk-rows { display: flex; flex-direction: column; }
  .sk-row { display: grid; grid-template-columns: minmax(130px, .8fr) auto minmax(150px, 1.3fr); gap: 14px; align-items: center; padding: 6px 2px; border-bottom: 1px solid rgba(255,255,255,.07); }
  .sk-row .nm { font-weight: 700; }
  .sk-row .nm small { font-weight: 600; color: #a9a59b; margin-left: 6px; }
  .sk-row .gt { text-align: right; font-size: 12px; line-height: 1.35; color: #d9cfb4; font-variant-numeric: tabular-nums; }
  .sk-seg { display: inline-flex; border: 1px solid rgba(255,255,255,.14); border-radius: 3px; overflow: hidden; }
  .sk-seg button { all: unset; box-sizing: border-box; cursor: pointer; min-height: 34px; padding: 7px 13px; font-weight: 600; font-size: 12px; color: #a9a59b; }
  .sk-seg button + button { border-left: 1px solid rgba(255,255,255,.1); }
  .sk-seg button:hover, .sk-seg button:focus-visible { color: #fff; background: rgba(255,255,255,.06); }
  .sk-seg button.on { color: #ffe9b0; background: rgba(150,112,36,.42); }
  .sk-seg button[disabled] { opacity: .35; cursor: not-allowed; }
  .sk-foot { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; margin: 12px 0 6px; }
  .sk-foot .tot { flex: 1 1 300px; font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .sk-foot .tot small { display: block; font-size: 12px; font-weight: 500; color: #a9a59b; }
  .sk-foot .btns { display: flex; gap: 8px; flex-wrap: wrap; }
  .sk-foot .mini-btn, .sk-done .mini-btn { min-height: 40px; padding: 8px 14px; }
  .sk-done { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 10px 12px; margin-bottom: 10px; border-left: 3px solid #86dbbf; background: rgba(30,66,58,.45); }
  .sk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 6px; margin-top: 8px; max-height: 42vh; overflow: auto; scrollbar-width: thin; }
  .sk-it { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 6px; border: 1px solid rgba(255,255,255,.09); border-radius: 2px; background: #0c1018; }
  .sk-it { content-visibility: auto; contain-intrinsic-size: auto 54px; }
  .sk-it:is(:hover,:focus-within) { border-color: rgba(201,169,104,.6); }
  .sk-it img { width: 34px; height: 34px; flex: none; }
  .sk-it .tx { flex: 1; min-width: 0; }
  .sk-it .tx b { font-size: 11.5px; line-height: 1.25; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .sk-it .tx small { display: block; color: #a9a59b; font-size: 11px; }
  .sk-it .sk-lock { width: 30px; height: 30px; flex: none; }
  .sk-it.safe { border-color: rgba(134,219,191,.4); }
  .sk-it.safe .tx small { color: #9fdcc6; }
  :is(.sk-lock, .sk-take, .sk-seg button):focus-visible { outline: 2px solid #f3d478; outline-offset: -1px; }
  .sk-take { all: unset; cursor: pointer; font-size: 11px; font-weight: 700; color: #d8b45a; padding: 6px 4px; }
  .sk-take:hover, .sk-take:focus-visible { color: #ffe9b0; text-decoration: underline; }
  .sk-visit .jq-action { flex: none; width: auto; }
  .sk-visit { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 10px 0; padding: 10px 14px; border-left: 3px solid #d8b45a; background: linear-gradient(100deg, rgba(70,54,20,.5), transparent); }
  /* the rules and the button stay put; only the list scrolls */
  @media (min-width: 881px) {
    body:not(.touch-ui) #cr-sack-modal .modal-box { display: flex; flex-direction: column; overflow: hidden; padding: 18px 22px 20px; }
    body:not(.touch-ui) #cr-sack-modal .modal-hero-banner { flex: none; }
    body:not(.touch-ui) #cr-sack-body { display: flex; flex-direction: column; min-height: 0; overflow-y: auto; }
    body:not(.touch-ui) #cr-sack-body > * { flex: none; }
    body:not(.touch-ui) #cr-sack-body > .sk-grid { flex: 0 1 auto; min-height: 118px; max-height: none; align-content: start; }
  }
  @media (max-height: 620px) and (min-width: 641px) { .sk-row { padding: 2px; } .sk-seg button { min-height: 30px; padding: 4px 13px; } .sk-foot { margin: 7px 0 2px; } }
  @media (max-width: 640px) { .sk-row { grid-template-columns: 1fr auto; } .sk-row .gt { grid-column: 1 / -1; text-align: left; } }`;
  const ensureCss = () => {
    if (document.getElementById('cr-sack-css')) return;
    const st = document.createElement('style'); st.id = 'cr-sack-css'; st.textContent = CSS; document.head.appendChild(st);
  };
  ensureCss();      // at load, so the loading screen can prepare how it looks (mmo_smooth.js)
  const LOCK = (on) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.2" ${on ? 'fill="currentColor"' : ''}/><path d="${on ? 'M5 7V5a3 3 0 0 1 6 0v2' : 'M5 7V4.6a3 3 0 0 1 5.8-1'}"/></svg>`;

  // what a clear-out returns, with the range where a dismantle has a chance of one more
  function yieldRange(it) {
    const y = craft().YIELD[it.rarity], lo = {}, hi = {};
    [0, 1].forEach((up) => {
      const o = {};
      Object.keys(y).forEach((k) => { const n = Math.floor(y[k]) + (up && y[k] % 1 ? 1 : 0); if (n > 0) o[k] = n; });
      const ks = Object.keys(o); if (it.ilvl >= 20 && ks.length) o[ks[ks.length - 1]] += 1;
      Object.keys(y).forEach((k) => { const n = o[k] || 0; lo[k] = Math.min(lo[k] ?? 1e9, n); hi[k] = Math.max(hi[k] || 0, n); });
    });
    return { lo, hi };
  }
  const blank = () => ({ n: 0, gold: 0, shards: 0, lo: {}, hi: {} });
  function count(sum, it, act) {
    sum.n++;
    if (act === 'sell') { sum.gold += it.value || 0; sum.shards += shardsFor(it); return; }
    const y = yieldRange(it);
    Object.keys(y.hi).forEach((k) => { sum.lo[k] = (sum.lo[k] || 0) + y.lo[k]; sum.hi[k] = (sum.hi[k] || 0) + y.hi[k]; });
  }
  function gains(s) {
    const out = [];
    if (s.gold) out.push(`${num(s.gold)} gold`);
    if (s.shards) out.push(`${num(s.shards)} shard${s.shards === 1 ? '' : 's'}`);
    (craft() ? craft().MATS : []).forEach((m) => { const a = s.lo[m.id] || 0, b = s.hi[m.id] || 0; if (b) out.push(`${a === b ? num(a) : a + '–' + b} ${m.name}`); });
    return out.join(', ');
  }

  Object.assign(GP, {
    // Redrawing a list throws away the button a keyboard player stands on. Take note of it, and go back to it after
    // (or to its neighbour if the piece is gone). A mouse player never sees any of this.
    keepFocus(root) {
      const a = document.activeElement; if (!root || !a || a === root || !root.contains(a) || !a.matches(':focus-visible')) return null;
      const all = () => [...root.querySelectorAll('button:not([disabled]),select,[tabindex="0"]')], id = (e) => e.getAttribute('onclick') || e.getAttribute('onfocus') || e.tagName;
      const at = all().indexOf(a), me = id(a);
      return () => { const l = all(), e = l.find((x) => id(x) === me) || l[Math.min(at, l.length - 1)]; if (e) e.focus(); };
    },
    sackItems() { const S = this.mmoState; if (!S) return []; if (!Array.isArray(S.sack)) S.sack = []; return S.sack; },

    // ---- the rules -------------------------------------------------------------------------------
    // Common / Uncommon gear that is no use to this hero: monsters leave its worth in gold instead
    lootOutgrown(it) {
      return !!(it && it.slot && this.mmoState && idx(it) < 2 && !it.power && !it.set && !(this.isUpgrade && this.isUpgrade(it)));
    },
    // why a piece is worth keeping ('' = it isn't)
    lootReason(it) {
      const S = this.mmoState; if (!it || !it.slot || !S) return '';
      if (it.lock) return 'Locked';
      if (it.out) return '';
      if (it.rarity === 'chrono') return 'Chrono';
      const mine = !it.clsList || it.clsList.includes(this.player.classId);
      if (it.set && !((S.setLog || {})[it.set] || []).includes(it.slot)) return 'New set piece';
      if (it.power && mine) {
        const own = Object.values(S.equip || {}).concat(S.bag).some((o) => o && o !== it && o.uid !== it.uid && o.power === it.power);
        if (!own) return 'New power';
      }
      if (mine) {                                                       // a level or two too early still counts
        const score = this.itemScore(it), worn = S.equip[it.slot];
        const spare = S.bag.some((o) => o.slot === it.slot && o.uid !== it.uid && (!o.clsList || o.clsList.includes(this.player.classId)) &&
          o.req <= Math.max(it.req, this.player.level) && this.itemScore(o) >= score);
        if (score > this.itemScore(worn) * 1.001 && !spare) return 'Upgrade';
      }
      return '';
    },
    lootForBag(it) { return !!(it && (it.crafted || it.rarity === 'mythic' || this.lootReason(it))); },
    lootFits(it) {
      const S = this.mmoState; if (!S || !it) return true;
      if (this.sackItems().length < SIZE) return true;
      return this.lootForBag(it) && S.bag.length < M.BAG_SIZE;
    },

    // ---- in and out of the sack ------------------------------------------------------------------
    pickupItem(it) {
      const S = this.mmoState;
      if (!it || !it.slot || !S || !S.bag) return orig.pickupItem.apply(this, arguments);
      if (this.lootForBag(it) && S.bag.length < M.BAG_SIZE) return orig.pickupItem.apply(this, arguments);
      const sack = this.sackItems();
      if (sack.length >= SIZE) {
        const t = performance.now();
        if (t - (this._bagFullToast || -1e9) > 6000) { this._bagFullToast = t; this.showLootToast('Loot sack full. Empty it at Kaelen or any quest giver.'); }
        return false;
      }
      sack.push(it);
      if (this.spawnFloatingText && !this._cvS && !this.holdEpisodeNotices?.()) this.spawnFloatingText(this.player.pos, `${it.name} · sack`, RAR[it.rarity].color, idx(it) >= 3 ? 15 : 12);
      if (!S.sackSeen) { S.sackSeen = true; this.showLootToast('Spare gear goes into your loot sack. Clear it out at Kaelen or any quest giver.'); }
      else if (sack.length === NEARLY) this.showLootToast(`Loot sack nearly full (${NEARLY}/${SIZE}). Clear it out at Kaelen or any quest giver.`);
      if (active('inventory-modal')) this.renderInventoryModal();
      this.saveMMOState();
      return true;
    },
    // the piece you replace goes to the sack once it is outgrown
    equipItem(uid) {
      const S = this.mmoState, it = S && S.bag.find((i) => i.uid === uid), prev = it && S.equip[it.slot];
      const r = orig.equipItem.apply(this, arguments);
      if (prev && S.equip[it.slot] === it && this.sackItems().length < SIZE && !this.lootForBag(prev)) {
        const k = S.bag.indexOf(prev);
        if (k >= 0) { S.bag.splice(k, 1); S.sack.push(prev); this.saveMMOState(); if (active('inventory-modal')) this.renderInventoryModal(); }
      }
      return r;
    },
    lootFind(uid) { const S = this.mmoState; return S && (S.bag.find((i) => i.uid === uid) || this.sackItems().find((i) => i.uid === uid)); },
    lootLock(uid) {
      const it = this.lootFind(uid); if (!it) return;
      if (it.lock) delete it.lock; else it.lock = true;
      this.sackRefresh();
    },
    sackPut(uid) {
      const S = this.mmoState, k = S.bag.findIndex((i) => i.uid === uid); if (k < 0) return;
      if (S.bag[k].lock) { this.showLootToast('Unlock it first.'); return; }
      if (this.sackItems().length >= SIZE) { this.showLootToast('Loot sack full. Empty it at Kaelen or any quest giver.'); return; }
      const it = S.bag.splice(k, 1)[0]; it.out = true; S.sack.push(it);
      this.sackRefresh();
    },
    sackTake(uid) {
      const S = this.mmoState, sack = this.sackItems(), k = sack.findIndex((i) => i.uid === uid); if (k < 0) return;
      if (S.bag.length >= M.BAG_SIZE) { this.showLootToast('Your bag is full.'); return; }
      const it = sack.splice(k, 1)[0]; delete it.out; it.lock = true; S.bag.push(it);      // taken back on purpose: keep it safe
      this.sackRefresh();
    },
    bagSpare() { const S = this.mmoState; return S ? S.bag.filter((it) => !this.lootForBag(it)) : []; },
    sackTidy() {
      const S = this.mmoState, spare = this.bagSpare().slice(0, SIZE - this.sackItems().length);
      if (!spare.length) return;
      const go = new Set(spare); S.bag = S.bag.filter((it) => !go.has(it)); S.sack.push(...spare);
      this.showLootToast(`Moved ${spare.length} spare piece${spare.length === 1 ? '' : 's'} to the sack.`);
      this.sackRefresh();
    },
    sackRefresh(quiet = false) {
      if (this.hideItemTip) this.hideItemTip();
      if (!quiet) this.audio?.playSample?.('ui_select', 1.1, .25);
      this.saveMMOState();
      if (active('inventory-modal')) this.renderInventoryModal();
      if (active('cr-sack-modal')) this.renderSack();
    },

    // ---- the clear-out ---------------------------------------------------------------------------
    sackAct(r) { const a = (this.mmoState.sackAct || {})[r] || DEF[r] || 'keep'; return a === 'break' && !canBreak({ rarity: r }) ? 'sell' : a; },
    sackSet(r, a) { const S = this.mmoState; (S.sackAct || (S.sackAct = {}))[r] = a; this.sackRefresh(); },
    sackPlan() {
      const by = {}, all = blank(), go = []; let safe = 0;
      this.sackItems().forEach((it) => {
        const g = by[it.rarity] || (by[it.rarity] = { total: 0, sum: blank() }); g.total++;
        if (this.lootReason(it)) { safe++; return; }
        const act = this.sackAct(it.rarity); if (act === 'keep') return;
        go.push([it, act]); count(g.sum, it, act); count(all, it, act);
      });
      return { by, all, go, safe };
    },
    sackClear() {
      const S = this.mmoState, P = this.player, plan = this.sackPlan(); if (!plan.go.length) return;
      const C = this.craftState ? this.craftState() : null, got = { gold: 0, shards: 0, mats: {} }, gone = new Set();
      plan.go.forEach(([it, act]) => {
        if (act === 'sell') { got.gold += it.value || 0; got.shards += shardsFor(it); }
        else { const y = this.salvageOne(it); if (!y) return; Object.keys(y).forEach((k) => { got.mats[k] = (got.mats[k] || 0) + y[k]; }); }
        gone.add(it);
      });
      P.gold += got.gold; P.shards += got.shards;
      S.sack = S.sack.filter((it) => !gone.has(it));
      this._skBack = { S, items: [...gone], got, broke: C ? plan.go.filter((x) => x[1] === 'break').length : 0 };
      const sold = !!(got.gold || got.shards) && !!this.audio?.playFeedback?.('p6_sell', .33);
      if (!sold) this.audio?.playSalvage?.();
      this.sackRefresh(sold);
    },
    sackUndo() {
      const B = this._skBack, S = this.mmoState, P = this.player; if (!B || B.S !== S) return;
      const C = this.craftState ? this.craftState() : { mats: {} }, m = B.got.mats;
      if (P.gold < B.got.gold || P.shards < B.got.shards || Object.keys(m).some((k) => (C.mats[k] || 0) < m[k])) {
        this.audio?.playFeedback?.('p6_denied', .23);
        this._skWarn = 'You have already spent part of what it paid, so it can\'t be bought back yet.'; this.renderSack(); return;
      }
      if (this.sackItems().length + B.items.length > SIZE) { this.audio?.playFeedback?.('p6_denied', .23); this._skWarn = 'There isn\'t enough room in the sack to take it all back.'; this.renderSack(); return; }
      P.gold -= B.got.gold; P.shards -= B.got.shards; Object.keys(m).forEach((k) => { C.mats[k] -= m[k]; });
      if (C.salvaged) C.salvaged = Math.max(0, C.salvaged - B.broke);
      S.sack.push(...B.items); this._skBack = null;
      this.sackRefresh(!!this.audio?.playFeedback?.('p6_buy', .30));
    },

    sackUi() {
      ensureCss();
      if (!document.getElementById('cr-sack-modal')) {
        const el = document.createElement('div'); el.id = 'cr-sack-modal'; el.className = 'modal-backdrop';
        el.innerHTML = `<div class="modal-box"><div class="modal-hero-banner"><div><div class="modal-title">CLEAR OUT LOOT</div><div id="cr-sack-sub" style="font-size:12px;color:var(--text-main);"></div></div>
          <div style="display:flex;gap:8px;"><button class="mini-btn" onclick="window.game.sackBack()">Back</button><button class="mini-btn" onclick="window.game.closeModals()">Close</button></div></div><div id="cr-sack-body"></div></div>`;
        (document.getElementById('inventory-modal')?.parentElement || document.body).appendChild(el);
      }
    },
    openSack(from) {
      this.sackUi();
      this._skFrom = from; this._skWarn = '';
      this.openModal('cr-sack-modal'); this.renderSack();
    },
    sackBack() { const f = this._skFrom; if (f === 'blacksmith') { this.openModal('npc-modal'); this.renderNPCModal('blacksmith'); } else { this.openModal('mmo-quest-modal'); this._questView = 'giver'; this.renderQuestGiver(); } },

    renderSack() {
      const body = document.getElementById('cr-sack-body'); if (!body || !this.mmoState) return;
      const sack = this.sackItems(), plan = this.sackPlan(), B = this._skBack && this._skBack.S === this.mmoState ? this._skBack : null;
      const who = this._skFrom === 'blacksmith' ? 'Grand Blacksmith Kaelen' : (M.QUEST_GIVERS[this._qgZone] || {}).name || 'Merchant';
      document.getElementById('cr-sack-sub').textContent = `${who} · Sack ${sack.length}/${SIZE} · You have ${num(this.player.gold)} gold`;
      const order = Object.keys(RAR).filter((r) => plan.by[r]);
      const rows = order.map((r) => {
        const g = plan.by[r], act = this.sackAct(r), held = g.total - g.sum.n;
        const seg = ACT.map(([id, t]) => `<button type="button" class="${act === id ? 'on' : ''}" aria-pressed="${act === id}" ${id === 'break' && !canBreak({ rarity: r }) ? 'disabled' : ''} onclick="window.game.sackSet('${r}','${id}')">${t}</button>`).join('');
        return `<div class="sk-row"><div class="nm" style="color:${RAR[r].color}">${esc(RAR[r].name)}<small>${g.total}${act !== 'keep' && held ? `, ${held} kept safe` : ''}</small></div><div class="sk-seg">${seg}</div><div class="gt">${act === 'keep' ? 'Stays in the sack' : gains(g.sum) || 'All kept safe'}</div></div>`;
      }).join('');
      const spare = this.bagSpare().length, n = plan.all.n;
      const g0 = B ? blank() : null; if (B) { g0.gold = B.got.gold; g0.shards = B.got.shards; g0.lo = g0.hi = B.got.mats; }
      const list = sack.slice().sort((a, b) => idx(b) - idx(a) || b.ilvl - a.ilvl).map((it) => {
        const why = this.lootReason(it), cmp = it.clsList && !it.clsList.includes(this.player.classId) ? 'Other class' : `Item level ${it.ilvl}`;
        return `<div class="sk-it${why ? ' safe' : ''}" onmouseenter="window.game.showItemTip('${it.uid}', event)" onmouseleave="window.game.hideItemTip()"><img src="${this.lootIcon(it)}" alt="">
          <div class="tx"><b style="color:${RAR[it.rarity].color}">${esc(it.name)}</b><small>${why ? 'Safe: ' + why.toLowerCase() : cmp}</small></div>
          <button type="button" class="sk-take" onclick="window.game.sackTake('${it.uid}')" onfocus="window.game.showItemTip('${it.uid}', event)" onblur="window.game.hideItemTip()" aria-label="Take ${esc(it.name)}" title="Move back to your bag and lock it">Take</button>${this.lockBtn(it)}</div>`;
      }).join('');
      const top = body.querySelector('.sk-grid')?.scrollTop || 0, back = this.keepFocus(body);
      body.innerHTML = `${B ? `<div class="sk-done"><div>Cleared ${B.items.length} piece${B.items.length === 1 ? '' : 's'} for <b>${gains(g0)}</b>.</div><button class="mini-btn" onclick="window.game.sackUndo()">Buy it all back</button></div>` : ''}
        ${this._skWarn ? `<div class="sk-note" style="color:#ffb4b4;margin-bottom:8px;">${esc(this._skWarn)}</div>` : ''}
        ${sack.length ? `<div class="sk-rows">${rows}</div>
        <div class="sk-foot"><div class="tot">${n ? 'You get ' + gains(plan.all) : 'Nothing set to clear'}<small>${plan.safe ? `${plan.safe} piece${plan.safe === 1 ? '' : 's'} kept safe: locked, upgrades or new finds` : 'Lock a piece below to keep it out of the clear-out'}</small></div>
          <div class="btns">${spare ? `<button class="mini-btn" onclick="window.game.sackTidy()">Add ${spare} spare from bag</button>` : ''}${n ? `<button class="cta-btn" style="padding:10px 18px;font-size:13px;" onclick="window.game.sackClear()">Clear out ${n}</button>` : ''}</div></div>
        <div class="sk-grid">${list}</div>` : `<div class="sk-note" style="padding:14px 0;">Your sack is empty. Gear that doesn't beat what you wear lands here as you fight.</div>${spare ? `<button class="mini-btn" style="min-height:40px;padding:8px 14px;" onclick="window.game.sackTidy()">Add ${spare} spare from bag</button>` : ''}`}`;
      this._skWarn = '';
      const grid = body.querySelector('.sk-grid'); if (grid) grid.scrollTop = top;
      if (back) back();
    },
    lockBtn(it) { ensureCss(); return `<button type="button" class="sk-lock${it.lock ? ' on' : ''}" aria-pressed="${!!it.lock}" aria-label="${it.lock ? 'Unlock' : 'Lock'}" title="${it.lock ? 'Locked: never cleared out. Click to unlock' : 'Lock: keep it out of every clear-out'}" onclick="event.stopPropagation();window.game.lootLock('${it.uid}')">${LOCK(it.lock)}</button>`; },

    // ---- the merchants ---------------------------------------------------------------------------
    renderQuestGiver() {
      const r = orig.renderQuestGiver.apply(this, arguments);
      const body = document.getElementById('mmo-quest-body');
      if (this._questView !== 'giver' || !body || !this.mmoState || body.querySelector('.sk-visit')) return r;
      const n = this.sackItems().length, spare = this.bagSpare().length; if (!n && !spare) return r;
      ensureCss();
      const el = document.createElement('div'); el.className = 'sk-visit';
      el.innerHTML = `<div>${n ? `Your loot sack holds <b>${n}</b> piece${n === 1 ? '' : 's'}` : `Your bag has <b>${spare}</b> spare piece${spare === 1 ? '' : 's'}`}</div><button type="button" class="jq-action" onclick="window.game.openSack('giver')">Clear out loot</button>`;
      const a = body.querySelector('.jq-brief'); if (a) a.after(el); else body.prepend(el);
      return r;
    },
    renderNPCModal(id = this.activeNpcId) {
      const r = orig.renderNPCModal.apply(this, arguments);
      const grid = id === 'blacksmith' && this.mmoState && document.querySelector('#npc-modal-body .npc-services-grid');
      if (grid && !grid.querySelector('.sk-card')) {
        const n = this.sackItems().length, el = document.createElement('div'); el.className = 'npc-service-card sk-card';
        el.innerHTML = `<div style="font-family:'Cinzel',serif;font-weight:700;color:var(--gold-bright);">Clear Out Loot</div>
          <div style="font-size:12px;color:var(--text-muted);">Sell or dismantle your loot sack in one go. It holds <b>${n}</b> piece${n === 1 ? '' : 's'}.</div>
          <button class="mini-btn" style="margin-top:auto;padding:8px;" onclick="window.game.openSack('blacksmith')">Open Loot Sack</button>`;
        grid.appendChild(el);
      }
      return r;
    }
  });
  window.CR_SACK = { SIZE, DEF };
})();
