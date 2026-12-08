/* =============================================================================
 * Chrono-Rift — tidy phone HUD + a real phone menu (portrait phones)
 *
 *  Before: the right-hand column piled up. The chest timer sat on the ☰ Menu button, AUTO on Map/Gear,
 *  the mount buttons on Emotes. In the default Clean HUD, ☰ and Chat were completely covered, so a
 *  phone had no menu and no way back to character select. The old menu panel also opened underneath
 *  the minimap, rewards popup and Lyra's caption, and it was see-through.
 *
 *  Here (touch, portrait):
 *   • the right column is stacked every half second below the minimap: quick buttons, chest timer,
 *     AUTO, mounts. Nothing can overlap, whatever the HUD mode.
 *   • the quick column keeps ☰ Menu, Map, Gear and Chat. Quests, Hall of Fame and Emotes move into the menu.
 *   • ☰ opens a full-screen, opaque menu sheet. At the top: ⇦ CHARACTERS (save & return to your heroes,
 *     tap twice). Below: every action of the old panel, plus Quests, Map, Hall of Fame, Emotes, HUD layout
 *     and Full screen.
 *   • less clutter: the quest tracker shows Lyra and the current quest only (bounties, daily-reward and
 *     set lines stay in the quest log / Journey), no locked
 *     "UNLOCKS AT…" skill placeholders or locked mounts, a smaller Lyra caption, and no duplicate story
 *     objective under the First Hunt banner.
 *
 *  Off switch: ?phoneui=0 (or localStorage cr_phoneui_off = 1).
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('phoneui') === '0';
  try { if (localStorage.getItem('cr_phoneui_off') === '1') off = true; } catch (e) { /* storage blocked */ }
  window.CR_PHONEUI = { off };
  if (off) return;

  const GP = ChronoRiftCoOpGame.prototype;
  const portrait = () => document.body.classList.contains('touch-ui') && window.innerHeight > 500 && window.innerWidth < 700;

  const css = `
  /* ---- decluttering (touch, portrait) ---- */
  body.cr-pui #story-tracker .cr-bounty, body.cr-pui #story-tracker .cr-daily-trk, body.cr-pui #story-tracker .cr-set-trk,
  body.cr-pui #skill-bar .skill-slot.cr-locked,
  body.cr-pui #travel-bar button.locked,
  body.cr-pui #mmo-quick button[data-a="quests"], body.cr-pui #mmo-quick button[data-a="fame"], body.cr-pui #mmo-quick button[data-a="emote"],
  body.cr-pui.cr-opb-on #cr-story-obj { display: none !important; }
  body.cr-pui #cr-story-talk { font-size: 13px !important; line-height: 1.35 !important; max-width: min(72vw, 270px) !important; width: max-content !important; top: 31% !important; }
  body.cr-pui #mmo-quick { flex-direction: column !important; gap: 6px !important; right: 6px !important; bottom: auto !important; }
  body.cr-pui #mmo-quick button { width: 34px !important; height: 34px !important; }
  body.cr-pui #mmo-quick button[data-a="menu"] { border-color: rgba(243,200,107,.85) !important; box-shadow: 0 0 0 1px rgba(0,0,0,.6), 0 0 10px rgba(243,200,107,.35) !important; }
  body.cr-pui.menu-open #network-panel, body.cr-pui.menu-open #mmo-menu-close { display: none !important; }

  /* ---- the phone menu sheet ---- */
  #cr-pmenu { display: none; position: fixed; inset: 0; z-index: 9000; background: rgba(6,8,14,.97); color: #f5f2eb;
    font: 600 14px/1.3 Inter, system-ui, sans-serif; overflow-y: auto; -webkit-overflow-scrolling: touch;
    padding: calc(12px + env(safe-area-inset-top)) 14px calc(18px + env(safe-area-inset-bottom)); box-sizing: border-box; }
  #cr-pmenu.on { display: block; }
  #cr-pmenu .pm-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
  #cr-pmenu .pm-title { font: 800 15px/1 Cinzel, Georgia, serif; letter-spacing: .14em; color: #f3c86b; }
  #cr-pmenu .pm-x { all: unset; cursor: pointer; padding: 8px 12px; border-radius: 10px; border: 1px solid rgba(243,200,107,.45); font: 700 13px/1 Inter, sans-serif; }
  #cr-pmenu .pm-exit { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%; cursor: pointer;
    padding: 14px 16px; margin-bottom: 14px; border-radius: 12px; background: linear-gradient(180deg, rgba(120,32,32,.9), rgba(70,16,20,.95));
    border: 1.5px solid rgba(255,150,120,.55); font: 800 15px/1.2 Inter, sans-serif; }
  #cr-pmenu .pm-exit small { display: block; font: 500 11.5px/1.3 Inter, sans-serif; opacity: .8; margin-top: 2px; }
  #cr-pmenu .pm-exit.arm { background: linear-gradient(180deg, rgba(190,60,40,.95), rgba(120,28,24,.98)); border-color: #ffb08a; }
  #cr-pmenu .pm-sec { font: 700 10.5px/1 Inter, sans-serif; letter-spacing: .16em; color: rgba(243,200,107,.75); margin: 12px 2px 8px; text-transform: uppercase; }
  #cr-pmenu .pm-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  #cr-pmenu .pm-grid button { all: unset; box-sizing: border-box; cursor: pointer; min-height: 46px; padding: 10px 12px; border-radius: 10px;
    background: rgba(26,30,44,.95); border: 1px solid rgba(243,200,107,.28); font: 600 13.5px/1.25 Inter, sans-serif; display: flex; align-items: center; gap: 6px; }
  #cr-pmenu .pm-grid button:active, #cr-pmenu .pm-exit:active { transform: scale(.97); }
  #cr-pmenu .pm-grid button .bd { margin-left: auto; min-width: 18px; padding: 1px 5px; border-radius: 9px; background: #f3c86b; color: #1a1206; font: 800 11px/16px Inter, sans-serif; text-align: center; }
  `;

  // actions that live in the old panel, matched by their label (that panel's buttons have no ids)
  const PANEL = [
    { re: /^🎒|Inventory/i, sec: 'hero' }, { id: 'btn-talents', sec: 'hero' }, { id: 'btn-gacha', sec: 'hero' },
    { re: /Relic Forge/i, sec: 'hero' }, { re: /Hall of Legends/i, sec: 'world' }, { re: /Switch Class/i, sec: 'hero' },
    { re: /Story/i, sec: 'world' }, { re: /Rooms/i, sec: 'coop' }, { re: /Invite/i, sec: 'coop' }, { re: /AI Squad/i, sec: 'coop' },
    { id: 'btn-mute', sec: 'set', stay: true }, { id: 'btn-gfx', sec: 'set', stay: true }, { id: 'btn-comfort', sec: 'set' },
    { id: 'btn-controls', sec: 'set' }, { id: 'btn-tutorial', sec: 'set' }
  ];
  const SECS = [['hero', 'Your hero'], ['world', 'World'], ['coop', 'Co-op'], ['set', 'Settings']];

  function shown(el, stopAt) {
    for (let n = el; n && n !== stopAt; n = n.parentElement) {
      if (n.hidden || n.style.display === 'none') return false;
      const d = getComputedStyle(n).display; if (d === 'none' && n !== stopAt) return false;
    }
    return true;
  }

  const orig = { updateMMOWorld: GP.updateMMOWorld };
  Object.assign(GP, {
    puiEnsure() {
      if (this._pui) return this._pui;
      const st = document.createElement('style'); st.id = 'cr-pui-css'; st.textContent = css; document.head.appendChild(st);
      const sheet = document.createElement('div'); sheet.id = 'cr-pmenu'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Menu');
      document.body.appendChild(sheet);
      sheet.addEventListener('click', (e) => this.puiClick(e));
      // ☰ opens this sheet instead of the old panel (capture: runs before mmo_mobile's own handler)
      document.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('#mmo-quick [data-a="menu"]');
        if (!b || !document.body.classList.contains('cr-pui')) return;
        e.stopPropagation(); e.preventDefault();
        if (this.audio && this.audio.init) this.audio.init();
        this.puiOpen();
      }, true);
      this._pui = { sheet, t: 0, arm: 0, items: [] };
      return this._pui;
    },

    puiOpen() {
      const P = this.puiEnsure();
      document.body.classList.remove('menu-open', 'chat-open');
      this.puiRender();
      P.sheet.classList.add('on'); P.sheet.scrollTop = 0;
      document.body.classList.add('cr-pm-on');
      if (this.resetTouchControls) { try { this.resetTouchControls(); } catch (e) { /* ignore */ } }
    },

    puiClose() {
      const P = this._pui; if (!P) return;
      P.sheet.classList.remove('on'); P.arm = 0;
      document.body.classList.remove('cr-pm-on');
    },

    puiRender() {
      const P = this._pui, np = document.getElementById('network-panel');
      const items = [];
      const quick = (a, label, sec) => { const b = document.querySelector(`#mmo-quick [data-a="${a}"]`); if (b) items.push({ el: b, label, sec }); };
      quick('quests', '📜 Quests', 'hero');
      quick('map', '🗺️ World Map', 'world');
      quick('fame', '🏆 Hall of Fame', 'world');
      quick('emote', '😀 Emotes', 'coop');
      quick('chat', '💬 Chat', 'coop');
      if (np) {
        const btns = [...np.querySelectorAll('button')];
        PANEL.forEach((d) => {
          const b = d.id ? document.getElementById(d.id) : btns.find((x) => d.re.test(x.textContent.trim()));
          if (!b || !np.contains(b) || !shown(b, np)) return;
          const badge = b.querySelector('[class*="badge"]');
          let label = b.textContent.trim();
          let bd = '';
          if (badge) {
            const bt = badge.textContent.trim();
            label = label.replace(bt, '').trim();
            if (bt && badge.style.display !== 'none' && getComputedStyle(badge).display !== 'none') bd = bt;
          }
          label = label.replace(/\s*\[[^\]]+\]\s*/g, ' ').trim();         // no keyboard hints on a phone
          items.push({ el: b, label, sec: d.sec, stay: !!d.stay, bd });
        });
      }
      items.push({ fn: () => this.cycleHudMode && this.cycleHudMode(), label: '👁 HUD layout', sec: 'set', stay: true });
      if (this.toggleFullscreen) items.push({ fn: () => this.toggleFullscreen(), label: '⛶ Full screen', sec: 'set' });
      P.items = items;
      const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      let h = `<div class="pm-head"><span class="pm-title">MENU</span><button class="pm-x" data-x="1">✕ Close</button></div>`;
      h += `<button class="pm-exit${P.arm ? ' arm' : ''}" data-exit="1"><span style="font-size:20px">⇦</span><span>${P.arm ? 'Tap again to save &amp; exit' : 'Characters'}<small>${P.arm ? 'Your hero is saved first' : 'Save and return to your heroes'}</small></span></button>`;
      SECS.forEach(([k, name]) => {
        const list = items.map((it, i) => [it, i]).filter(([it]) => it.sec === k);
        if (!list.length) return;
        h += `<div class="pm-sec">${name}</div><div class="pm-grid">` +
          list.map(([it, i]) => `<button data-i="${i}">${esc(it.label)}${it.bd ? `<span class="bd">${esc(it.bd)}</span>` : ''}</button>`).join('') + '</div>';
      });
      P.sheet.innerHTML = h;
    },

    puiClick(e) {
      const P = this._pui, b = e.target.closest('button'); if (!b) return;
      if (b.dataset.x) { this.puiClose(); return; }
      if (b.dataset.exit) {
        if (!P.arm) { P.arm = performance.now(); this.puiRender(); return; }
        this.puiClose();
        this.puiLeave();
        return;
      }
      const it = P.items[+b.dataset.i]; if (!it) return;
      if (!it.stay) this.puiClose();
      try { if (it.fn) it.fn(); else it.el.click(); } catch (err) { console.warn('[phoneui]', err); }
      document.body.classList.remove('menu-open');
      if (it.stay) setTimeout(() => { if (P.sheet.classList.contains('on')) this.puiRender(); }, 150);
    },

    // the confirm already happened in the sheet (a second tap); window.confirm can be blocked inside game portals
    puiLeave() {
      if (!this.acctLeaveToCharacters) { location.reload(); return; }
      const c0 = window.confirm;
      window.confirm = () => true;
      let p;
      try { p = this.acctLeaveToCharacters(); } finally { setTimeout(() => { window.confirm = c0; }, 0); }
      return p;
    },

    // stack the right-hand column under the minimap so nothing overlaps, whatever the HUD mode
    puiLayout() {
      const put = (el, top) => { el.style.setProperty('top', Math.round(top) + 'px', 'important'); el.style.setProperty('bottom', 'auto', 'important'); el.style.setProperty('right', '6px', 'important'); el.style.setProperty('left', 'auto', 'important'); };
      const vis = (el) => el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
      const mm = document.getElementById('minimap-wrap');
      let y = 6;
      if (vis(mm)) { const r = mm.getBoundingClientRect(); y = r.bottom + 6; }
      ['mmo-quick', 'cr-chest', 'cr-ah-btn', 'travel-bar'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        if (!vis(el)) { if (el.dataset.puiTop) { ['top', 'bottom', 'right', 'left'].forEach((k) => el.style.removeProperty(k)); delete el.dataset.puiTop; } return; }
        put(el, y); el.dataset.puiTop = '1';
        y += el.getBoundingClientRect().height + 8;
      });
    },

    puiUnlayout() {
      ['mmo-quick', 'cr-chest', 'cr-ah-btn', 'travel-bar'].forEach((id) => {
        const el = document.getElementById(id);
        if (el && el.dataset.puiTop) { ['top', 'bottom', 'right', 'left'].forEach((k) => el.style.removeProperty(k)); delete el.dataset.puiTop; }
      });
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld ? orig.updateMMOWorld.apply(this, arguments) : undefined;
      try {
        const P = this.puiEnsure();
        P.t -= (dt || 0.016);
        if (P.t <= 0) {
          P.t = 0.5;
          const on = portrait();
          document.body.classList.toggle('cr-pui', on);
          if (on) this.puiLayout();
          else { this.puiUnlayout(); if (P.sheet.classList.contains('on')) this.puiClose(); }
          if (P.arm && performance.now() - P.arm > 4000) { P.arm = 0; if (P.sheet.classList.contains('on')) this.puiRender(); }
        }
      } catch (e) { if (!this._puiErr) { this._puiErr = 1; console.warn('[phoneui]', e); } }
      return r;
    }
  });
})();
