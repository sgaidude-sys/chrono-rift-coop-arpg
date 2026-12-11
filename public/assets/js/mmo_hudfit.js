/* =============================================================================
 * Chrono-Rift — HUD fit: keeps the desktop HUD panels from overlapping on shorter screens
 *
 *  Every half second (desktop only):
 *   • the chest timer sits just under the hero card (the Paragon pill makes that card taller),
 *   • the chat panel stops left of the move hints and skill bar when they share the same rows,
 *   • the quest tracker ends above the chat panel instead of running under it.
 *  Off switch: ?hudfit=0
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  if (new URLSearchParams(location.search).get('hudfit') === '0') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { updateMMOWorld: GP.updateMMOWorld };
  const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.height > 0 && r.width > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const setI = (e, k, v) => { if (e && e.style.getPropertyValue(k) !== v) e.style.setProperty(k, v, 'important'); };
  const clr = (e, k) => { if (e && e.style.getPropertyValue(k)) e.style.removeProperty(k); };

  function fit() {
    const B = document.body;
    const chest = document.getElementById('cr-chest'), id = document.getElementById('ui-ident');
    const chat = document.getElementById('chat-panel'), dir = document.getElementById('dir-moves');
    const s1 = document.getElementById('slot-1'), tr = document.getElementById('story-tracker');
    if (B.classList.contains('touch-ui')) { [chest, chat].forEach((e) => { clr(e, 'top'); clr(e, 'width'); }); clr(tr, 'max-height'); return; }
    // chest timer under the hero card
    if (chest && vis(id)) {
      const b = id.getBoundingClientRect().bottom;
      if (b > 90) setI(chest, 'top', Math.round(b + 4) + 'px'); else clr(chest, 'top');
    }
    // chat panel left of the move hints / skill bar
    if (vis(chat)) {
      const c = chat.getBoundingClientRect();
      let edge = Infinity;
      [dir, s1].forEach((e) => { if (vis(e)) { const r = e.getBoundingClientRect(); if (r.top < c.bottom + 30 && r.left > c.left) edge = Math.min(edge, r.left); } });
      if (edge < c.left + 290 + 8) setI(chat, 'width', Math.max(170, Math.round(edge - 10 - c.left)) + 'px'); else clr(chat, 'width');
      // quest tracker ends above the chat
      if (vis(tr)) {
        const t = tr.getBoundingClientRect(), top = chat.getBoundingClientRect().top;
        const room = Math.round(top - 8 - t.top);
        if (room < 278) setI(tr, 'max-height', Math.max(110, room) + 'px'); else clr(tr, 'max-height');
      }
    }
  }

  GP.updateMMOWorld = function (dt) {
    const r = orig.updateMMOWorld.apply(this, arguments);
    this._hudFitT = (this._hudFitT || 0) - (dt || 0);
    if (this._hudFitT <= 0) { this._hudFitT = 0.5; try { fit(); } catch (e) { /* layout only */ } }
    return r;
  };
  window.addEventListener('resize', () => { try { fit(); } catch (e) { /* layout only */ } });
})();
