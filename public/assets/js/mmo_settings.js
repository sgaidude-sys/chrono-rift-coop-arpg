/* =============================================================================
 * Chrono-Rift — Settings (desktop)
 *
 *  Tabs: Sound · Display · Controls · Comfort · Game
 *   - Sound: volumes for everything, music, effects, voices and surroundings. They
 *     drive the gains made in ChronoAudioEngine.init (audio.userVol), after the
 *     mixer's own fades, so ducking and boss music keep working.
 *   - Display: graphics (Automatic lets the game lower it by itself), damage numbers,
 *     frame rate, full screen where the page allows it.
 *   - Controls: change any key (window.CR_KEYS, top of index.html), mouse look.
 *   - Comfort: the rows of mmo_teach.js / mmo_flair.js.
 *   - Game: the old panel (rooms, invite, story...), without what has its own icon.
 *  Phones keep their own menu (mmo_phoneui.js).
 *
 *  Saved per device: cr_vol_v1, cr_opts_v1, cr_show_fps, cr_keys_v1.
 *  'cr-settings' is sent on window after every change.
 * ============================================================================= */
(function () {
  'use strict';
  const read = (k, d) => { try { return Object.assign({}, d, JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return Object.assign({}, d); } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* this visit only */ } };
  const VOL = read('cr_vol_v1', { master: 100, music: 100, sfx: 100, voice: 100, amb: 100 });
  const O = window.CR_OPTS = read('cr_opts_v1', { look: 1, invert: false, nums: 'all' });
  const told = () => window.dispatchEvent(new Event('cr-settings'));
  // a slider at half should sound about half as loud
  const level = (v) => Math.pow(Math.max(0, Math.min(100, +v || 0)) / 100, 1.7);
  window.CR_VOL = (id) => level(VOL[id] == null ? 100 : VOL[id]);

  const GP = ChronoRiftCoOpGame.prototype;
  const orig = { openSettings: GP.openSettings, openComfort: GP.openComfort, spawnFloatingText: GP.spawnFloatingText, initMMOWorld: GP.initMMOWorld, toggleAudio: GP.toggleAudio, closeModals: GP.closeModals };
  const touch = () => document.body.classList.contains('touch-ui');
  const K = window.CR_KEYS;

  const css = `
  body:not(.touch-ui) #settings-modal .modal-box { width: min(720px, 94vw) !important; max-width: none; height: min(540px, 92vh); max-height: none !important; padding: 0 !important; display: grid !important;
    grid-template: auto minmax(0, 1fr) / 156px minmax(0, 1fr); overflow: hidden !important; }
  #settings-modal .ui-set-head { grid-column: 1 / 3; margin: 0; padding: 16px 20px 13px; }
  #settings-modal .st-tabs { display: flex; flex-direction: column; gap: 2px; padding: 12px 0; border-right: 1px solid rgba(154,164,184,.16); }
  #settings-modal .st-tabs button { all: unset; box-sizing: border-box; cursor: pointer; padding: 11px 14px 11px 20px; font: 700 13px 'Cinzel', Georgia, serif; letter-spacing: .06em; color: rgba(245,242,235,.66); border-left: 2px solid transparent; }
  #settings-modal .st-tabs button:hover { color: #f6e7be; background: rgba(212,175,82,.06); }
  #settings-modal .st-tabs button[aria-selected=true] { color: #f6e7be; border-left-color: #d4af52; background: linear-gradient(90deg, rgba(212,175,82,.14), transparent); }
  #settings-modal .st-pane { overflow-y: auto; overscroll-behavior: contain; padding: 8px 22px 20px; scrollbar-width: thin; scrollbar-color: rgba(212,175,82,.4) transparent; }
  #settings-modal .st-pane[hidden] { display: none !important; }
  #settings-modal .st-pane .cf-row { min-height: 34px; }
  #settings-modal .st-pane h3 { margin: 14px 0 2px; font: 700 11px 'Cinzel', Georgia, serif; letter-spacing: .14em; color: #d4af52; text-transform: uppercase; }
  #settings-modal .st-pane button:focus-visible, #settings-modal .st-tabs button:focus-visible, #settings-modal input:focus-visible { outline: 2px solid #f5d882; outline-offset: 2px; }
  #settings-modal .st-tabs button:focus-visible { outline-offset: -2px; }
  #settings-modal .st-sl { display: flex; align-items: center; gap: 12px; flex: 0 0 min(280px, 52%); }
  #settings-modal .st-sl output { width: 34px; text-align: right; font: 700 12.5px 'Plus Jakarta Sans', Inter, sans-serif; font-variant-numeric: tabular-nums; color: #f3d478; }
  #settings-modal input[type=range] { -webkit-appearance: none; appearance: none; flex: 1; min-width: 0; height: 22px; background: none; cursor: pointer; margin: 0; }
  #settings-modal input[type=range]::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: linear-gradient(90deg, #d4af52 var(--p, 50%), rgba(154,164,184,.26) var(--p, 50%)); }
  #settings-modal input[type=range]::-moz-range-track { height: 4px; border-radius: 2px; background: linear-gradient(90deg, #d4af52 var(--p, 50%), rgba(154,164,184,.26) var(--p, 50%)); }
  #settings-modal input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 11px; height: 18px; margin-top: -7px; border-radius: 2px; background: #f3dfa6; border: 1px solid #6d5522; box-shadow: 0 1px 4px rgba(0,0,0,.6); }
  #settings-modal input[type=range]::-moz-range-thumb { width: 9px; height: 16px; border-radius: 2px; background: #f3dfa6; border: 1px solid #6d5522; }
  #settings-modal .st-pane.muted input[type=range] { opacity: .45; }
  #settings-modal .st-note { margin: 8px 0 2px; font: 500 12px/1.5 'Plus Jakarta Sans', Inter, sans-serif; color: rgba(245,242,235,.62); }
  #settings-modal .st-keys { display: grid; grid-template-columns: 1fr 1fr; column-gap: 24px; }
  #settings-modal .st-key { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 38px; border-bottom: 1px solid rgba(255,255,255,.07); font: 600 12.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #f5f2eb; }
  #settings-modal .st-key button { all: unset; box-sizing: border-box; cursor: pointer; min-width: 52px; padding: 5px 9px; text-align: center; border-radius: 2px; border: 1px solid rgba(154,164,184,.34); background: rgba(255,255,255,.04); font: 700 12px 'Plus Jakarta Sans', Inter, sans-serif; color: #f6e7be; }
  #settings-modal .st-key button:hover { border-color: #d4af52; }
  #settings-modal .st-key button.new { border-color: rgba(212,175,82,.75); }
  #settings-modal .st-key button.wait { background: #d4af52; border-color: #f5d882; color: #1a1206; }
  #settings-modal .st-acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
  #settings-modal .st-acts button { all: unset; box-sizing: border-box; cursor: pointer; padding: 8px 14px; border-radius: 2px; border: 1px solid rgba(212,175,82,.42); font: 600 12.5px 'Plus Jakarta Sans', Inter, sans-serif; color: #f6e7be; background: rgba(212,175,82,.07); }
  #settings-modal .st-acts button:hover { border-color: #e4c265; background: rgba(212,175,82,.15); }
  /* Game: what has its own tab here or its own icon at the top right is not repeated */
  body:not(.touch-ui) #settings-modal .st-pane :is(#btn-mute, #btn-gfx, #btn-comfort, #btn-controls, #btn-talents, #btn-gacha, .st-dup) { display: none !important; }
  #settings-modal #coop-diag-line, #settings-modal #hud-fps { display: none !important; }
  body:not(.touch-ui) #settings-modal .st-pane #network-panel { display: grid !important; grid-template-columns: 1fr 1fr; gap: 8px !important; }
  body:not(.touch-ui) #settings-modal .st-pane #network-panel .net-status-row { grid-column: 1 / 3; margin: 8px 0 6px; }
  body:not(.touch-ui) #settings-modal .st-pane #network-panel .net-actions { display: contents !important; }
  #settings-modal .st-pane #hud-room-code { color: #f3d478 !important; background: rgba(212,175,82,.1) !important; border-color: rgba(212,175,82,.4) !important; border-radius: 2px !important; }
  body:not(.touch-ui) #settings-modal #st-comfort .cf-row:has([data-k=haptics]) { display: none; }
  #settings-modal .st-pane #btn-chronicles { margin-top: 8px !important; width: 100%; box-sizing: border-box; padding: 10px 12px !important; text-align: left; font-size: 12px !important; }
  @media (max-width: 620px) { body:not(.touch-ui) #settings-modal .modal-box { grid-template-columns: 112px minmax(0, 1fr); } #settings-modal .st-tabs button { padding-left: 12px; font-size: 12px; } #settings-modal .st-keys { grid-template-columns: 1fr; } }
  @media (max-height: 430px) { #settings-modal .st-tabs button { padding-top: 7px; padding-bottom: 7px; } #settings-modal .ui-set-head { padding: 9px 20px 8px; } }
  `;

  const TABS = [['sound', 'Sound'], ['display', 'Display'], ['controls', 'Controls'], ['comfort', 'Comfort'], ['game', 'Game']];
  const SOUND = [['master', 'Everything', ''], ['music', 'Music', ''], ['sfx', 'Sound effects', 'Hits, skills, monsters and menus'], ['voice', 'Voices', 'Lyra, heroes and story'], ['amb', 'Surroundings', 'Wind, birds, water and town']];
  const KEYS = [
    ['Moving', [['KeyW', 'Forward'], ['KeyS', 'Back'], ['KeyA', 'Left'], ['KeyD', 'Right'], ['Space', 'Dodge roll'], ['AltLeft', 'Jump'], ['KeyQ', 'Turn view left'], ['KeyE', 'Turn view right']]],
    ['Fighting', [['Digit1', 'Attack'], ['Digit2', 'Heavy skill'], ['Digit3', 'Movement skill'], ['Digit4', 'Class skill'], ['KeyR', 'Ultimate'], ['KeyG', 'Block'], ['KeyF', 'Talk / slam down'], ['KeyC', 'Elixir']]],
    ['Windows', [['KeyM', 'World map'], ['KeyI', 'Inventory'], ['KeyK', 'Talents'], ['KeyO', 'Quests']]]
  ];
  const row = (t, s, right) => `<div class="cf-row"><div>${t}${s ? `<small>${s}</small>` : ''}</div>${right}</div>`;
  const seg = (o, cur, list) => `<div class="cf-seg" role="group">${list.map(([v, l]) => `<button data-o="${o}" data-v="${v}" aria-pressed="${String(cur) === String(v)}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const slider = (id, v, min, max, step, name) => `<div class="st-sl"><input type="range" data-r="${id}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${name}" style="--p:${(v - min) / (max - min) * 100}%"><output>${Math.round(v * (max > 10 ? 1 : 100))}</output></div>`;

  let tab = 'sound', waiting = null;
  const wait = (c) => { waiting = c; K.hold = !!c; };          // while waiting, CR_KEYS lets the real key through
  const canFull = () => !window.CR_CG && !window.CR_OFFLINE && document.fullscreenEnabled && document.documentElement.requestFullscreen;

  Object.assign(GP, {
    stBuild() {
      const box = document.querySelector('#settings-modal .modal-box'), slot = document.getElementById('ui-settings-slot');
      if (!box || !slot || box.querySelector('.st-tabs')) return;
      const st = document.createElement('style'); st.id = 'cr-set-css'; st.textContent = css; document.head.appendChild(st);
      const bar = document.createElement('div'); bar.className = 'st-tabs'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-orientation', 'vertical');
      bar.innerHTML = TABS.map(([id, n]) => `<button role="tab" id="st-tab-${id}" data-t="${id}" aria-controls="st-${id}">${n}</button>`).join('');
      const extra = [...box.children].filter(e => e !== slot && !e.classList.contains('ui-set-head'));
      box.appendChild(bar);
      for (const [id] of TABS) {
        const p = document.createElement('div'); p.className = 'st-pane' + (id === 'game' ? '' : ' cf-body-own'); p.id = 'st-' + id; p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', 'st-tab-' + id); p.hidden = true;
        if (id === 'game') { p.append(slot, ...extra); } else if (id === 'comfort') p.classList.add('cf-body');
        box.appendChild(p);
      }
      document.querySelectorAll('#network-panel .mini-btn').forEach(b => { if (/Inventory|Story/.test(b.textContent)) b.classList.add('st-dup'); });
      bar.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) this.stShow(b.dataset.t); });
      bar.addEventListener('keydown', e => {
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return;
        e.preventDefault(); e.stopPropagation(); const i = TABS.findIndex(t => t[0] === tab); this.stShow(TABS[(i + d + TABS.length) % TABS.length][0]); bar.querySelector('[aria-selected=true]').focus();
      });
      box.addEventListener('input', e => { const r = e.target.closest('[data-r]'); if (r) this.stSlide(r); });
      box.addEventListener('change', e => { if (e.target.matches('[data-r]')) { this.stSave(); told(); } });
      // a slider keeps the keyboard after a mouse drag: hand it back, so Esc closes the window at the first press
      box.addEventListener('pointerup', e => { if (e.target.matches && e.target.matches('[data-r]')) setTimeout(() => e.target.blur(), 0); });
      box.addEventListener('keydown', e => { if (e.key === 'Escape' && e.target.matches('[data-r]')) { e.stopPropagation(); e.target.blur(); this.closeModals(); } });
      box.addEventListener('click', e => { const b = e.target.closest('[data-o],[data-key],[data-act]'); if (b) this.stClick(b); });
      window.addEventListener('keydown', e => this.stKey(e), true);
      window.addEventListener('mousedown', e => { if (waiting && !(e.target.closest && e.target.closest('[data-key]'))) { wait(null); this.stFill('controls'); } }, true);
      window.addEventListener('cr-keys', () => this.stCaps());
    },

    stShow(id) {
      if (!TABS.some(t => t[0] === id)) id = 'sound';
      tab = id; wait(null);
      document.querySelectorAll('#settings-modal .st-tabs button').forEach(b => { const on = b.dataset.t === id; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
      document.querySelectorAll('#settings-modal .st-pane').forEach(p => { p.hidden = p.id !== 'st-' + id; });
      this.stFill(id);
    },

    stFill(id) {
      const p = document.getElementById('st-' + id); if (!p) return;
      if (id === 'sound') {
        const off = this.audio && this.audio.muted, portal = window.CR_CG && CR_CG.muted;
        p.classList.toggle('muted', !!(off || portal));
        p.innerHTML = '<div class="cf-body">' + SOUND.map(([k, n, s]) => row(n, s, slider(k, VOL[k], 0, 100, 1, n + ' volume'))).join('') + row('Sound', '', seg('mute', !!off, [['false', 'On'], ['true', 'Off']])) + '</div>' + (portal ? '<div class="st-note">Sound is switched off on the CrazyGames page.</div>' : '');
      } else if (id === 'display') {
        let q = null, fps = null; try { q = localStorage.getItem('cr_gfx_quality_v2'); fps = localStorage.getItem('cr_show_fps'); } catch (e) { /* storage blocked */ }
        const now = { low: 'Low', medium: 'Medium', high: 'High' }[this.gfxQuality] || 'High';
        p.innerHTML = '<div class="cf-body">' + row('Graphics', q ? 'Automatic lowers it by itself when the game runs slowly' : `Now: ${this._ultraLow ? 'Very low' : now}. Lowers itself when the game runs slowly`, seg('gfx', q || 'auto', [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]))
          + row('Damage numbers', '', seg('nums', O.nums, [['all', 'All'], ['crits', 'Criticals'], ['off', 'Off']]))
          + row('Frame rate', 'Small counter at the top right', seg('fps', fps === '1', [['true', 'Show'], ['false', 'Hide']]))
          + (canFull() ? row('Full screen', '', seg('full', !!document.fullscreenElement, [['true', 'On'], ['false', 'Off']])) : '') + '</div>';
      } else if (id === 'controls') {
        p.innerHTML = '<div class="cf-body">' + row('Mouse look speed', 'Hold the right mouse button and drag', slider('look', O.look, .4, 2, .1, 'Mouse look speed')) + row('Up and down', '', seg('invert', !!O.invert, [['false', 'Normal'], ['true', 'Reversed']])) + '</div>'
          + '<div class="st-note">Click a key to change it. If the new key is already used, the two swap places.</div>'
          + KEYS.map(([h, l]) => `<h3>${h}</h3><div class="st-keys">${l.map(([c, n]) => `<div class="st-key"><span>${n}</span><button data-key="${c}" class="${waiting === c ? 'wait' : K.at(c) !== c ? 'new' : ''}" aria-label="${n}, key ${K.label(c)}. Change">${waiting === c ? 'Press a key' : K.label(c)}</button></div>`).join('')}</div>`).join('')
          + '<div class="st-acts"><button data-act="keys0">Reset keys</button><button data-act="sheet">All moves [F1]</button></div>';
      } else if (id === 'comfort') this.renderComfort();
    },

    stSlide(r) {
      const v = +r.value, id = r.dataset.r;
      r.style.setProperty('--p', (v - r.min) / (r.max - r.min) * 100 + '%');
      r.nextElementSibling.textContent = Math.round(v * (r.max > 10 ? 1 : 100));
      if (id === 'look') { O.look = v; return; }
      VOL[id] = v;
      const A = this.audio, n = A && A.ctx && A.userVol && A.userVol[id];
      if (n) n.gain.setTargetAtTime(level(v), A.ctx.currentTime, .03);
      if (v > 0 && A && A.muted) { this.toggleAudio(); }        // moving a volume means wanting to hear it
    },
    stSave() { write('cr_vol_v1', JSON.stringify(VOL)); write('cr_opts_v1', JSON.stringify(O)); },

    stClick(b) {
      const k = b.dataset.o, v = b.dataset.v;
      if (b.dataset.key) { wait(waiting === b.dataset.key ? null : b.dataset.key); this.stFill('controls'); const n = document.querySelector(`#st-controls [data-key="${b.dataset.key}"]`); if (n) n.focus({ preventScroll: true }); return; }
      if (b.dataset.act === 'keys0') { K.reset(); this.stFill('controls'); return; }
      if (b.dataset.act === 'sheet') { this.openControlsSheet(); return; }
      if (k === 'mute') { if (String(!!(this.audio && this.audio.muted)) !== v) this.toggleAudio(); }
      else if (k === 'gfx') {
        if (v === 'auto') { try { localStorage.removeItem('cr_gfx_quality_v2'); } catch (e) { /* storage blocked */ } }
        else if (this.gfxQuality !== v || this._ultraLow) this.setGraphicsQuality(v);
        else write('cr_gfx_quality_v2', v);
      }
      else if (k === 'nums') O.nums = v;
      else if (k === 'invert') O.invert = v === 'true';
      else if (k === 'fps') write('cr_show_fps', v === 'true' ? '1' : '0');
      else if (k === 'full') { const d = document, go = v === 'true' ? d.documentElement.requestFullscreen() : d.fullscreenElement && d.exitFullscreen(); Promise.resolve(go).catch(() => {}).then(() => this.stFill('display')); return; }
      this.stSave(); told();
      const at = document.activeElement === b; this.stFill(tab);
      if (at) { const n = document.querySelector(`#st-${tab} [data-o="${k}"][data-v="${v}"]`); if (n) n.focus({ preventScroll: true }); }
    },

    // the next key pressed becomes the key for the waiting action
    stKey(e) {
      if (!waiting) return;
      if (!document.querySelector('#settings-modal.active')) { wait(null); return; }
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      const c = e.code, want = waiting;
      if (/^(Shift|Alt|Control|Meta|OS)Right$|^(Meta|OS|Control)|^F\d+$|^(Enter|NumpadEnter|Tab|ContextMenu)$/.test(c)) return;   // the page or the browser needs these
      wait(null);
      if (c !== 'Escape') K.set(want, c);
      this.stFill('controls');
      const n = document.querySelector(`#st-controls [data-key="${want}"]`); if (n) n.focus({ preventScroll: true });
    },

    // key labels on the skill circles and in the list of moves
    stCaps() {
      const S = { 'slot-1': 'Digit1', 'slot-2': 'Digit2', 'slot-3': 'Digit3', 'slot-4': 'Digit4', 'slot-5': 'KeyR', 'slot-jump': 'Space', 'slot-potion': 'KeyC' };
      for (const id in S) { const s = document.querySelector(`#${id} .skill-key`); if (s) s.textContent = K.label(S[id]); }
      document.querySelectorAll('#controls-modal [data-k]').forEach(s => { const l = s.dataset.k; s.textContent = l === 'ALT' ? K.label('AltLeft') : /^(\w|SPACE)$/.test(l) ? K.k(l) : l; });
      const f = document.querySelector('#interact-prompt .key-cap'); if (f) f.textContent = K.label('KeyF');
      if (tab === 'controls' && document.querySelector('#settings-modal.active')) this.stFill('controls');
    },

    initMMOWorld() {
      const r = orig.initMMOWorld.apply(this, arguments);
      try { if (!touch()) this.stBuild(); this.stCaps(); } catch (e) { console.warn('[settings]', e); }
      return r;
    },

    openSettings(to) {
      const r = orig.openSettings.apply(this, arguments);
      if (!touch()) { this.stBuild(); this.stShow(typeof to === 'string' ? to : tab); }
      else if (document.getElementById('st-game')) this.stShow('game');       // built on a computer, now used by touch
      return r;
    },
    openComfort() { return touch() ? orig.openComfort.apply(this, arguments) : this.openSettings('comfort'); },

    toggleAudio() {
      const r = orig.toggleAudio.apply(this, arguments);
      if (tab === 'sound' && document.querySelector('#settings-modal.active')) {
        const p = document.getElementById('st-sound'), off = !!this.audio.muted;
        if (p) { p.classList.toggle('muted', off); p.querySelectorAll('[data-o=mute]').forEach(b => { const on = b.dataset.v === String(off); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
      }
      return r;
    },

    closeModals() { wait(null); return orig.closeModals.apply(this, arguments); },

    spawnFloatingText(pos, txt) {
      if (O.nums !== 'all') { const m = /^\d+( CRIT!)?$/.exec(String(txt || '')); if (m && (O.nums === 'off' || !m[1])) return; }
      return orig.spawnFloatingText.apply(this, arguments);
    }
  });
})();
