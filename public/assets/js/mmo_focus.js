/* =============================================================================
 * Chrono-Rift — play it yourself, with fewer pop-ups (desktop first)   ?focus=0 = off
 *
 *  The game is aimed at desktop players who want to fight themselves:
 *   • AUTO-HUNT is not offered during the story: the "Let your hero fight" card (mmo_hook.js) is gone. Phones keep
 *     their button. On desktop it opens after Episode I (mmo_engage.js) as a small tag beside the mounts.
 *   • The big centred reward cards (skill unlocked, play-time chest, companion, set piece, level reward,
 *     Paragon) become a small notice at the right edge under the minimap: no CONTINUE button, no
 *     click needed, it never covers the fight, and it fades by itself.
 *   • No "Before you depart" card (mmo_return.js: it opened when the mouse went toward the tab bar
 *     or after 40 s idle) and no "Rewards for playing today" strip (the chest on the HUD says it).
 *   • LEGENDARY / MYTHIC / CHRONO drops get their own reveal instead of the full-screen ink card
 *     (mmo_inkcine.js): a ribbon at the top in the item's colour with its icon, name, slot and power,
 *     and a light sweep (mmo_rewards.js adds the column of light on the hero). No screen take-over, no click.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  if (/[?&]focus=0\b/.test(location.search)) return;
  const GP = ChronoRiftCoOpGame.prototype;

  const CSS = `
  body:not(.touch-ui) #cr-ah-btn { position: static; pointer-events: auto; flex-direction: row; gap: 5px;
    width: auto; height: 24px; box-sizing: border-box; padding: 0 8px; border-radius: 2px; white-space: nowrap; font-size: 9.5px; color: #e9e3d4;
    background: rgba(11,14,22,.88); border: 1px solid rgba(212,175,85,.38); box-shadow: 0 1px 4px rgba(0,0,0,.45); animation: none; }
  body:not(.touch-ui) #cr-ah-btn:hover { border-color: #d4af55; }
  body:not(.touch-ui) #cr-ah-btn .ic { font-size: 13px; }
  body:not(.touch-ui) #cr-ah-btn .ic .cri { width: 15px; height: 15px; }
  body:not(.touch-ui) #cr-ah-btn .k { font: 700 9.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #f0dca4; opacity: 1; }
  body:not(.touch-ui) #cr-ah-btn.on { color: #b9ffd9; border-color: #2ee68a; background: rgba(10,40,26,.94); }
  body:not(.touch-ui) #cr-ah-btn.hold { color: #ffe7a3; border-color: #ffd56b; background: rgba(40,31,10,.94); }
  body.touch-ui #cr-ah-btn.hint { animation: none !important; }
  body:not(.touch-ui) #cr-ah-btn.hint { border-color: #ffd56b; }
  #cr-ahoffer { display: none !important; }
  body:not(.touch-ui) #cr-pulse { left: 16px !important; right: auto !important; top: auto !important; bottom: 236px !important;
    transform: none !important; font-size: 11.5px !important; max-width: 340px !important; text-align: left !important; }
  .cr-eng-card { left: auto !important; right: 16px !important; top: calc(230px + env(safe-area-inset-top)) !important;
    transform: none !important; width: 270px !important; padding: 11px 14px 12px !important; text-align: left !important;
    pointer-events: none !important; animation: crFocusIn .35s ease !important; z-index: 30 !important;
    box-shadow: 0 10px 30px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,248,232,.06) !important; }
  .cr-eng-card .k { font-size: 9px !important; letter-spacing: .24em !important; }
  .cr-eng-card .h { font-size: 15px !important; margin: 3px 0 2px !important; }
  .cr-eng-card .big { display: none !important; }
  .cr-eng-card .s { font-size: 11.5px !important; margin-top: 3px !important; }
  .cr-eng-card .nx { font-size: 10.5px !important; margin-top: 5px !important; }
  .cr-eng-card button { display: none !important; }
  body.touch-ui .cr-eng-card { top: calc(150px + env(safe-area-inset-top)) !important; right: 10px !important; width: 230px !important; }
  @keyframes crFocusIn { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: none; } }

  #cr-drop { position: fixed; left: 50%; top: calc(15% + env(safe-area-inset-top)); z-index: 40; pointer-events: none;
    transform: translateX(-50%); display: flex; align-items: center; gap: 16px; min-width: 360px; max-width: min(92vw, 520px);
    padding: 14px 26px 14px 16px; border-radius: 3px; overflow: hidden; color: #f3ead6;
    background: linear-gradient(90deg, rgba(6,7,11,.94), rgba(14,12,18,.92) 55%, rgba(6,7,11,.86));
    border: 1px solid var(--rc); box-shadow: 0 0 0 1px rgba(0,0,0,.9), 0 18px 50px rgba(0,0,0,.7), 0 0 34px -6px var(--rc);
    animation: crDropIn .55s cubic-bezier(.2,.9,.25,1.15) both; font-family: 'Plus Jakarta Sans', Inter, sans-serif; }
  #cr-drop.out { animation: crDropOut .5s ease forwards; }
  #cr-drop::before { content: ''; position: absolute; inset: 0; background: linear-gradient(105deg, transparent 35%, rgba(255,255,255,.22) 50%, transparent 65%);
    transform: translateX(-120%); animation: crDropSweep 1.4s .35s ease-out forwards; }
  #cr-drop::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: linear-gradient(90deg, transparent, var(--rc), transparent); }
  #cr-drop .ic { position: relative; flex: none; width: 58px; height: 58px; border: 1px solid var(--rc); border-radius: 3px;
    background: radial-gradient(circle at 50% 40%, color-mix(in srgb, var(--rc) 35%, transparent), rgba(0,0,0,.6) 70%); box-shadow: 0 0 18px -2px var(--rc), inset 0 0 12px rgba(0,0,0,.7); }
  #cr-drop .ic img { width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 0 6px var(--rc)); }
  #cr-drop .ic .halo { position: absolute; inset: -14px; border-radius: 50%; border: 1px dashed var(--rc); opacity: .55; animation: crDropSpin 6s linear infinite; }
  #cr-drop .k { font: 700 10px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .34em; color: var(--rc); text-shadow: 0 0 10px var(--rc); }
  #cr-drop .n { font: 600 19px 'Cinzel', Georgia, serif; letter-spacing: .04em; color: #fff4dc; margin: 3px 0 2px; line-height: 1.15; }
  #cr-drop .m { font: 500 11.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #c9c0ad; }
  #cr-drop .m b { color: var(--rc); font-weight: 700; }
  #cr-drop .h { font: 600 10px 'Plus Jakarta Sans', Inter, sans-serif; color: #8d8679; margin-top: 4px; letter-spacing: .06em; }
  @keyframes crDropIn { from { opacity: 0; transform: translateX(-50%) translateY(-14px) scale(.96); } to { opacity: 1; transform: translateX(-50%); } }
  @keyframes crDropOut { to { opacity: 0; transform: translateX(-50%) translateY(-10px); } }
  @keyframes crDropSweep { to { transform: translateX(120%); } }
  @keyframes crDropSpin { to { transform: rotate(360deg); } }
  `;
  const st = document.createElement('style'); st.id = 'cr-focus-css'; st.textContent = CSS;
  (document.head || document.documentElement).appendChild(st);

  // the small notice reads in about four seconds (the cards stayed 5.5-6.5 s waiting for a click)
  new MutationObserver((list) => {
    list.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.nodeType === 1 && n.classList && n.classList.contains('cr-eng-card') && !n._crFocus) {
        n._crFocus = true;
        setTimeout(() => { n.style.transition = 'opacity .5s ease'; n.style.opacity = '0'; }, 4200);
        setTimeout(() => { if (n.isConnected) n.remove(); }, 4800);
      }
    }));
  }).observe(document.body || document.documentElement, { childList: true });

  // ---- the rare-drop reveal ------------------------------------------------------------------------
  const RARE = { legendary: 1, mythic: 1, chrono: 1 };
  const esc = (t) => String(t || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dropQ = [];
  let dropBusy = false, lastDrop = 0;
  function nextDrop() {
    if (dropBusy || !dropQ.length) return;
    dropBusy = true;
    const [g, it, owner] = dropQ[0];
    if (owner !== g.player) { dropQ.shift(); dropBusy = false; nextDrop(); return; }
    if (g.holdEpisodeNotices?.() || g._lv || g.cutsceneActive) {
      setTimeout(() => { dropBusy = false; nextDrop(); }, 600);
      return;
    }
    dropQ.shift();
    const M = window.MMO || {};
    const R = (M.RARITIES || []).find((r) => r.id === it.rarity) || { name: it.rarity, color: '#ff9a2e' };
    const slot = ((M.EQUIP_SLOTS || []).find((x) => x.id === it.slot) || {}).name || '';
    const pw = it.power && window.CR_LEGEND && window.CR_LEGEND.POWERS && window.CR_LEGEND.POWERS[it.power];
    let icon = 'gear_sword'; try { icon = g.itemIconFile ? g.itemIconFile(it) : icon; } catch (e) { /* default */ }
    const touch = document.body.classList.contains('touch-ui');
    const el = document.createElement('div'); el.id = 'cr-drop';
    el.style.setProperty('--rc', R.color);
    el.innerHTML = `<div class="ic"><div class="halo"></div><img src="assets/icons/${icon}.webp${icon.startsWith('looks/') ? '?v=1' : ''}" alt=""></div>
      <div><div class="k">${esc(String(R.name).toUpperCase())} DROP</div><div class="n">${esc(it.name)}</div>
      <div class="m">${esc(slot)}${it.ilvl ? ' · Item Level ' + it.ilvl : ''}${pw ? ' · <b>✦ ' + esc(pw.name) + '</b>' : ''}</div>
      <div class="h">${touch ? 'In your bag' : 'In your bag · press I'}</div></div>`;
    document.querySelectorAll('#cr-drop').forEach((x) => x.remove());
    document.body.appendChild(el);
    try { if (g.audio && g.audio.playUI) g.audio.playUI('loot'); } catch (e) { /* audio */ }
    // the column of light on the hero comes from mmo_rewards.js
    setTimeout(() => el.classList.add('out'), 4600);
    setTimeout(() => { el.remove(); dropBusy = false; setTimeout(nextDrop, 300); }, 5100);
  }

  const orig = { pickupItem: GP.pickupItem, inkSting: GP.inkSting, epicCallout: GP.epicCallout, hudToast: GP.hudToast, hookPulse: GP.hookPulse };
  Object.assign(GP, {
    hookAutoOffer() { /* no Auto-Hunt offer: players fight themselves */ },
    showBye() { /* no "before you depart" card */ },
    // the live-world line waits while Episode I plays (it came up over Fungaron's ending)
    hookPulse() {
      const st = this.mqState && this.mqState();
      if (st && (st.mq.s !== 'done' || (st.mq.doneAt && Date.now() - st.mq.doneAt < 60000))) return undefined;
      return orig.hookPulse ? orig.hookPulse.apply(this, arguments) : undefined;
    },
    hudToast(msg) {
      if (/^🎁 Rewards for playing today/.test(String(msg || ''))) return undefined;
      return orig.hudToast ? orig.hudToast.apply(this, arguments) : undefined;
    },
    pickupItem(it) {
      const st = this.mmoState, fits = st && st.bag && st.bag.length < ((window.MMO && window.MMO.BAG_SIZE) || 80);
      if (fits && it && RARE[it.rarity]) {
        lastDrop = performance.now();
        dropQ.push([this, it, this.player]); setTimeout(nextDrop, 150);
      }
      return orig.pickupItem ? orig.pickupItem.apply(this, arguments) : undefined;
    },
    // the full-screen ink card for loot is replaced by the reveal above (boss intros keep theirs)
    inkSting(kind) {
      if (kind === 'loot') return undefined;
      return orig.inkSting ? orig.inkSting.apply(this, arguments) : undefined;
    },
    // the reveal says it already: no second "LEGENDARY!" shout over it
    epicCallout(text) {
      if (performance.now() - lastDrop < 2500 && /LEGENDARY|MYTHIC|CHRONO/i.test(String(text))) return undefined;
      return orig.epicCallout ? orig.epicCallout.apply(this, arguments) : undefined;
    }
  });
})();
