/* =============================================================================
 * Chrono-Rift — HUD fit: keeps the desktop HUD panels from overlapping on shorter screens
 *
 *  On layout changes (desktop only):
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
  const bounds = (e) => {
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return r.height && r.width && getComputedStyle(e).visibility !== 'hidden' ? r : null;
  };
  const setI = (e, k, v) => { if (e && e.style.getPropertyValue(k) !== v) e.style.setProperty(k, v, 'important'); };
  const clr = (e, k) => { if (e && e.style.getPropertyValue(k)) e.style.removeProperty(k); };

  function fit() {
    const B = document.body;
    const chest = document.getElementById('cr-chest'), id = document.getElementById('ui-ident');
    const chat = document.getElementById('chat-panel'), dir = document.getElementById('dir-moves');
    const s1 = document.getElementById('slot-1'), tr = document.getElementById('story-tracker');
    if (B.classList.contains('touch-ui')) { [chest, chat].forEach((e) => { clr(e, 'top'); clr(e, 'width'); }); clr(tr, 'max-height'); return; }
    if (B.classList.contains('cr-ep-shot') || B.classList.contains('cr-veiled')) return;
    // Measure all panels before changing styles. A width change is picked up
    // by the observer after layout, rather than synchronously reading it back.
    const card = chest && bounds(id), c = bounds(chat);
    const left = c && bounds(dir), slot = c && bounds(s1), tracker = c && bounds(tr);
    if (card) {
      if (card.bottom > 90) setI(chest,'top',Math.round(card.bottom + 4)+'px'); else clr(chest,'top');
    }
    if (!c) return;
    let edge = Infinity;
    for (const r of [left,slot]) {
      if (r && r.top < c.bottom + 30 && r.left > c.left) edge = Math.min(edge,r.left);
    }
    if (edge < c.left + 298) setI(chat,'width',Math.max(170,Math.round(edge-10-c.left))+'px');
    else clr(chat,'width');
    if (tracker) {
      const room = Math.round(c.top-8-tracker.top);
      if (room < 278) setI(tr,'max-height',Math.max(110,room)+'px'); else clr(tr,'max-height');
    }
  }

  let observer;
  function observePanels() {
    if (typeof ResizeObserver !== 'function') return;
    observer ||= new ResizeObserver(fit);
    for (const key of ['ui-ident','chat-panel','story-tracker','skill-bar','dir-moves']) {
      const node = document.getElementById(key);
      if (node && !node._fitObserved) { observer.observe(node); node._fitObserved=true; }
    }
  }

  GP.updateMMOWorld = function (dt) {
    const r = orig.updateMMOWorld.apply(this, arguments);
    this._hudFitT = (this._hudFitT || 0) - (dt || 0);
    // Let the browser present the HUD before the next fallback measurement.
    // Its dimensions are already known, and real resizes notify the observer.
    if (this._fitShot !== this._epShot) {
      this._fitShot = this._epShot;
      this._hudFitT = .25;
    }
    if (this._hudFitT <= 0) {
      try { observePanels(); fit(); } catch (e) { /* layout only */ }
      this._hudFitT = observer ? 2.5 : .5;
    }
    return r;
  };
  window.addEventListener('resize', () => { try { fit(); } catch (e) { /* layout only */ } });
})();
