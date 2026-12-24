/* =============================================================================
 * Chrono-Rift — a quieter screen: fewer pop-ups and less (but better) loot
 *
 * Players said there were too many pop-ups, too often, and too much loot (a bag always full).
 *  Works with mmo_calm.js (new heroes' first five levels hold the extras back): when those are
 *  released at Level 5 they now come one at a time instead of five cards in a few seconds.
 *
 *  ONE CARD AT A TIME
 *   • window.crCardQ(show, { prio }) queues a reward / unlock card instead of opening it on top of
 *     another (the shared .cr-eng-card used to delete the one on screen, so cards vanished unread).
 *   • A card waits while another card, a menu or a cutscene is open, keeps 6 s between cards, and
 *     waits for a lull in the fighting (up to 12 s; Auto-Hunt is always fighting).
 *   • The cards opened by game methods (Level 2 moment, unlock cards, Auto-Hunt offer, daily cache,
 *     Lyra's side goal) go through the same gate; the daily cache button opens at once.
 *
 *  LESS LOOT, LESS NOISE
 *   • Normal monsters drop an item 9% of the time (was 20%), affixed monsters' extra items are halved,
 *     elites' extra items 70%. Bosses, chests and rewards are unchanged.
 *   • Junk is sold on pickup (common items, and uncommon / off-class items below Rare that aren't an
 *     upgrade): the gold goes straight to the purse with a small "+12g" over the hero. Can be turned
 *     off in the bag ("Auto-sell junk"). A full bag sells its worst junk to fit a Rare or better.
 *   • Common / Uncommon upgrades are put on automatically; only Rare or better asks with the equip card.
 *   • Loot toasts only for Rare or better (or an upgrade), and loot lines in chat only for Epic or better.
 * ============================================================================= */
(function () {
  'use strict';
  const G = typeof ChronoRiftCoOpGame !== 'undefined' ? ChronoRiftCoOpGame : (window.game && window.game.constructor);
  if (!G) { console.warn('[quiet] game class not found'); return; }
  const GP = G.prototype;
  const M = window.MMO || {};

  // ------------------------------------------------------------------------------------------------
  // The card queue
  // ------------------------------------------------------------------------------------------------
  const CARD_SEL = ['#cr-chal-ban', '#cr-chal-end', '.cr-eng-card', '#cr-lvl-card', '#cr-unlock.on', '#cr-ahoffer.on', '#cr-daily.on', '#cr-lyra-intro.on',
    '#cr-dp-inv', '#cr-dp-card', '#cr-wb-card', '#cr-trial-card', '#cr-join-card'].join(',');
  const GAP_MS = 6000, LULL_MS = 2000, MAX_WAIT_MS = 12000, MAX_QUEUE = 5;
  const Q = [];
  let lastBusy = 0, pumping = 0;
  const now = () => performance.now();
  const shown = (el) => { if (!el || !el.isConnected) return false; const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.05 && el.getClientRects().length > 0; };
  function busyNow() {
    const g = window.game;
    // Episode shots use their own camera flag. No layout reads or reward
    // overlays while the player is watching the kill and Lyra's reply.
    if (g && (g._mqKillingBoss || g._mq?.shot || g._mq?.finale ||
        g.isAnyModalOpen || g.cutsceneActive || g._opOutro || g._epShot ||
        (g._ww && (g._ww.choiceT || g._ww.wavePending)))) return true;
    if (document.querySelector('.modal-overlay.active, .modal.active')) return true;
    const els = document.querySelectorAll(CARD_SEL);
    for (let i = 0; i < els.length; i++) if (shown(els[i])) return true;
    return false;
  }
  function fighting() { const g = window.game; return !!(g && g._lastCombatTime && now() - g._lastCombatTime < LULL_MS); }
  // free = nothing on screen, the gap since the last card has passed, nothing waiting in line
  function free() { if (busyNow()) { lastBusy = now(); return false; } return !Q.length && now() - lastBusy >= GAP_MS; }

  function pump() {
    if (!Q.length) { clearInterval(pumping); pumping = 0; return; }
    if (busyNow()) { lastBusy = now(); return; }
    if (now() - lastBusy < GAP_MS) return;
    Q.sort((a, b) => b.prio - a.prio || a.t - b.t);
    const it = Q[0];
    if (fighting() && now() - it.t < MAX_WAIT_MS) return;
    Q.shift();
    lastBusy = now();
    try { it.show(); } catch (e) { console.warn('[quiet] card failed', e); }
  }
  function crCardQ(show, opts) {
    const prio = (opts && opts.prio) || 1;
    if (opts && opts.key) { const i = Q.findIndex((x) => x.key === opts.key); if (i >= 0) Q.splice(i, 1); }
    Q.push({ show, prio, t: now(), key: opts && opts.key });
    while (Q.length > MAX_QUEUE) {                                        // drop the least important, oldest
      let worst = 0; for (let i = 1; i < Q.length; i++) if (Q[i].prio < Q[worst].prio) worst = i;
      Q.splice(worst, 1);
    }
    if (!pumping) pumping = setInterval(pump, 300);
    pump();
  }
  crCardQ.free = free;
  crCardQ.busy = busyNow;
  crCardQ.size = () => Q.length;
  window.crCardQ = crCardQ;

  // the player's own tap (e.g. the daily cache button on the tracker) opens at once; closing a card does not count
  const byPlayer = () => { const e = window.event; return !!(e && /click|pointer|mouse|touch|key/.test(e.type) &&
    !(e.target && e.target.closest && e.target.closest(CARD_SEL))); };

  // game methods that open a card: run now when the screen is free, otherwise wait in line.
  // poll = the game calls it every tick anyway, so a busy screen just means "not this time".
  function gate(name, prio, poll, tap) {
    const orig = GP[name];
    if (typeof orig !== 'function') return;
    GP[name] = function (...args) {
      if (this._calmPass || (tap && byPlayer())) return orig.apply(this, args);
      if (free()) { lastBusy = now(); return orig.apply(this, args); }
      if (poll) return undefined;
      crCardQ(() => { this._calmPass = true; try { orig.apply(this, args); } finally { this._calmPass = false; } }, { prio, key: name });
      return undefined;
    };
  }
  gate('firstLevelMoment', 3, false);
  gate('hookUnlockCheck', 2, true);
  gate('hookAutoOffer', 3, false);
  gate('dlyOpen', 1, false, true);
  gate('lyraFragIntro', 1, false);

  // ------------------------------------------------------------------------------------------------
  // Loot
  // ------------------------------------------------------------------------------------------------
  const RANK = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 5, chrono: 6 };
  const rank = (it) => (it && RANK[it.rarity] != null ? RANK[it.rarity] : 0);
  const KEEP_NORMAL = 0.45, KEEP_AFFIX = 0.5, KEEP_ELITE = 0.7;  // 20% -> 9% on normal monsters
  const PREF = 'cr_autosell';
  const autoSellOn = () => { try { return localStorage.getItem(PREF) !== '0'; } catch (e) { return true; } };

  const orig = {
    rollMobLoot: GP.rollMobLoot, spawnItemDrop: GP.spawnItemDrop, pickupItem: GP.pickupItem,
    showLootToast: GP.showLootToast, addChatMessage: GP.addChatMessage, queueEquipCard: GP.queueEquipCard,
    renderInventoryModal: GP.renderInventoryModal
  };

  Object.assign(GP, {
    rollMobLoot(mob) {
      if (!mob || mob.isBoss || mob.isWorldBoss) return orig.rollMobLoot.apply(this, arguments);
      this._calmMob = mob; this._calmFirst = true;
      try { return orig.rollMobLoot.apply(this, arguments); } finally { this._calmMob = null; }
    },

    spawnItemDrop(pos, item, gold, trophy) {
      const mob = this._calmMob;
      if (mob && item) {
        // the first item of a kill is the monster's own roll; later ones are affix / elite extras
        const keep = mob.isElite ? (this._calmFirst ? 1 : KEEP_ELITE) : (this._calmFirst ? KEEP_NORMAL : KEEP_AFFIX);
        this._calmFirst = false;
        if (rank(item) < 3 && Math.random() > keep) {                     // never thins out Epic or better
          if (!(gold > 0) && !trophy) return undefined;
          return orig.spawnItemDrop.call(this, pos, null, gold, trophy);
        }
      }
      return orig.spawnItemDrop.apply(this, arguments);
    },

    calmIsJunk(it) {
      if (!it || !it.slot || rank(it) >= 2) return false;
      if (it.power || it.setId || it.set) return false;                    // legendary powers / set pieces are never junk
      if (this.isUpgrade && this.isUpgrade(it)) return false;
      if (it.rarity === 'common') return true;
      const offClass = it.clsList && this.player && !it.clsList.includes(this.player.classId);
      return it.rarity === 'uncommon' || offClass;
    },

    calmSell(it, quiet) {
      const g = Math.max(1, Math.round(it.value || 1));
      this.player.gold += g;
      this._calmSold = (this._calmSold || 0) + g;
      if (!quiet && this.spawnFloatingText && this.player) this.spawnFloatingText(this.player.pos, `+${g}g`, '#e8c66a', 13);
      return g;
    },

    pickupItem(it) {
      const st = this.mmoState;
      if (it && st && st.bag && autoSellOn()) {
        if (this.calmIsJunk(it)) { this.calmSell(it); if (this.saveMMOState) this.saveMMOState(); return true; }
        // a full bag makes room for a Rare or better by selling its worst junk
        if (st.bag.length >= (M.BAG_SIZE || 80) && rank(it) >= 2) {
          let worst = -1, ws = Infinity;
          st.bag.forEach((b, i) => { if (this.calmIsJunk(b)) { const s = (this.itemScore ? this.itemScore(b) : 0); if (s < ws) { ws = s; worst = i; } } });
          if (worst >= 0) this.calmSell(st.bag.splice(worst, 1)[0], true);
        }
      }
      // quiet pickups: no toast / chat line unless Rare or better, or an upgrade
      const up = !!(it && this.isUpgrade && this.isUpgrade(it));
      this._calmQuiet = !!it && rank(it) < 2 && !up;
      this._calmQuietChat = !!it && rank(it) < 3;
      let r;
      try { r = orig.pickupItem.apply(this, arguments); } finally { this._calmQuiet = false; this._calmQuietChat = false; }
      // Common / Uncommon upgrades go straight on (no card); Rare or better still asks
      if (r && it && up && rank(it) < 2 && this.canEquip && this.canEquip(it) && this.equipItem &&
          st && st.bag && st.bag.some((b) => b.uid === it.uid)) {
        try {
          this.equipItem(it.uid);
          if (this.spawnFloatingText) this.spawnFloatingText(this.player.pos, `Equipped ${it.name} ▲`, '#2ee68a', 14);
        } catch (e) { /* equip is best effort */ }
      }
      return r;
    },

    queueEquipCard(it) {
      if (it && rank(it) < 2) return undefined;                           // handled above (auto-equip)
      return orig.queueEquipCard ? orig.queueEquipCard.apply(this, arguments) : undefined;
    },

    showLootToast(text) {
      const s = String(text || '');
      if (this._calmQuiet && /Looted \[/.test(s)) return undefined;
      // the same line twice within 4 s is shown once
      const t = now();
      if (this._calmLastToast === s && t - (this._calmLastToastT || 0) < 4000) return undefined;
      this._calmLastToast = s; this._calmLastToastT = t;
      return orig.showLootToast ? orig.showLootToast.apply(this, arguments) : undefined;
    },

    addChatMessage(from, text) {
      if (this._calmQuietChat && /Looted /.test(String(text || ''))) return undefined;
      return orig.addChatMessage ? orig.addChatMessage.apply(this, arguments) : undefined;
    },

    // the bag gets an "Auto-sell junk" switch next to its sell button
    renderInventoryModal() {
      const r = orig.renderInventoryModal ? orig.renderInventoryModal.apply(this, arguments) : undefined;
      try {
        const modal = document.getElementById('inventory-modal');
        if (modal && !modal.querySelector('#cr-autosell')) {
          const anchor = [...modal.querySelectorAll('button')].find((b) => /sell junk/i.test(b.textContent || ''));
          const lab = document.createElement('label');
          lab.id = 'cr-autosell';
          lab.title = 'Sell Common items, and Uncommon or other-class items below Rare that are not an upgrade, as soon as you pick them up';
          lab.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin:0 8px;font-size:12px;color:#d9cfb4;cursor:pointer;user-select:none';
          lab.innerHTML = `<input type="checkbox" ${autoSellOn() ? 'checked' : ''} style="accent-color:#e8c66a;cursor:pointer"> Auto-sell junk`;
          lab.querySelector('input').addEventListener('change', (e) => { try { localStorage.setItem(PREF, e.target.checked ? '1' : '0'); } catch (x) { /* storage blocked */ } });
          if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(lab, anchor.nextSibling);
          else { const head = modal.querySelector('.modal-header, h2, .inv-head'); if (head) head.appendChild(lab); }
        }
      } catch (e) { /* cosmetic */ }
      return r;
    }
  });
})();
