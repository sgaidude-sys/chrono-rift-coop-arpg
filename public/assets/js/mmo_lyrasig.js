/* =============================================================================
 * Chrono-Rift — Lyra's Signal: her fade, made visible
 *
 *  After the prologue Lyra speaks to you "over the rift". This keeps her on screen:
 *   • a small HUD frame (her portrait + "SIGNAL 78%") that loses colour, gains cracks and drops a
 *     step each time you reach a new zone. The drop is a moment: the frame shudders, a crack
 *     flashes in, and she says one short line.
 *   • her lines glitch as the signal weakens (letters drop out).
 *   • Infernal Rift: the signal is lost: the frame becomes an empty "LYRA — ?" outline and a
 *     faint gold mote drifts beside you where she used to walk.
 *   • Chrono Citadel: she comes back as a violet echo.
 *  Progress follows the furthest zone reached, so walking back to the Meadows does not heal her.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || typeof THREE === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const ORDER = ['meadows', 'whisperwood', 'catacombs', 'badlands', 'frostpeak', 'breach', 'infernal', 'citadel'];
  const SIG = { meadows: 100, whisperwood: 90, catacombs: 78, badlands: 64, frostpeak: 50, breach: 18, infernal: 0, citadel: 30 };
  const LINES = {
    whisperwood: "I'm still here... the trees make the signal thin.",
    catacombs: 'Your voice keeps cutting out. Or is it mine?',
    badlands: "I tried to picture my mother's face today. I couldn't.",
    frostpeak: "If I stop answering... keep walking. Promise me.",
    breach: "I can feel the rift pulling at me. Stay close.",
    infernal: '',
    citadel: "...I can see you again. I remember. I remember everything."
  };
  const ICON = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/portrait_ranger.webp';

  const CSS = `
  #cr-lyra-sig { position: fixed; left: calc(14px + env(safe-area-inset-left)); top: calc(var(--lsig-top, 232px) + env(safe-area-inset-top)); z-index: 13; display: none;
    align-items: center; gap: 9px; padding: 5px 11px 5px 5px; pointer-events: none; color: #F5F2EB; font-family: 'Plus Jakarta Sans', Inter, sans-serif;
    background: linear-gradient(90deg, rgba(10,12,20,.9), rgba(10,12,20,.55)); border-left: 2px solid rgba(217,181,106,.75); border-radius: 2px; }
  #cr-lyra-sig.on { display: flex; }
  body.cr-acct-on #cr-lyra-sig, body.hs-open #cr-lyra-sig, body.cr-title-on #cr-lyra-sig, body.cr-w1 #cr-lyra-sig { display: none !important; }
  #cr-lyra-sig .av { position: relative; width: 38px; height: 38px; flex: none; border-radius: 50%; overflow: hidden;
    border: 1.5px solid #e6c67c; box-shadow: 0 0 calc(var(--s) * 14px) rgba(255,210,120,calc(var(--s) * .8)); }
  #cr-lyra-sig .av img { width: 100%; height: 100%; object-fit: cover; display: block;
    filter: grayscale(calc(1 - var(--s))) brightness(calc(.55 + var(--s) * .45)) sepia(calc(var(--s) * .25)); opacity: calc(.35 + var(--s) * .65); }
  #cr-lyra-sig .av svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  #cr-lyra-sig .av svg path { stroke: rgba(225,200,255,.95); stroke-width: 1.4; fill: none; stroke-linecap: round; filter: drop-shadow(0 0 2px #a855f7); }
  #cr-lyra-sig .tx b { display: block; font: 700 11px 'Cinzel', serif; letter-spacing: .2em; color: #f1dfae; }
  #cr-lyra-sig .tx small { display: block; margin-top: 1px; font: 700 9.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .14em; color: rgba(245,242,235,.7); }
  #cr-lyra-sig .bar { width: 84px; height: 3px; margin-top: 4px; background: rgba(255,255,255,.12); overflow: hidden; }
  #cr-lyra-sig .bar i { display: block; height: 100%; width: calc(var(--s) * 100%); background: linear-gradient(90deg, #a855f7, #f3d98a); transition: width 1.2s ease; }
  #cr-lyra-sig.low .tx small { color: #d6a8ff; }
  #cr-lyra-sig.low .av { animation: lsigFlick 2.6s steps(1) infinite; }
  @keyframes lsigFlick { 0%, 91%, 95%, 100% { opacity: 1; } 92% { opacity: .35; } 96% { opacity: .6; } }
  #cr-lyra-sig.drop { animation: lsigDrop .9s ease-out; }
  @keyframes lsigDrop { 0% { transform: translateX(0); filter: brightness(2.2); } 15% { transform: translateX(-4px); } 30% { transform: translateX(4px); }
    45% { transform: translateX(-2px); } 60% { transform: translateX(0); filter: brightness(1); } }
  #cr-lyra-sig.lost { border-left-color: rgba(245,242,235,.25); background: rgba(10,12,20,.55); }
  #cr-lyra-sig.lost .av { border: 1.5px dashed rgba(245,242,235,.4); box-shadow: none; animation: none; }
  #cr-lyra-sig.lost .av img, #cr-lyra-sig.lost .av svg, #cr-lyra-sig.lost .bar { display: none; }
  #cr-lyra-sig.lost .av::after { content: '?'; position: absolute; inset: 0; display: grid; place-items: center; font: 700 17px 'Cinzel', serif; color: rgba(245,242,235,.45); }
  #cr-lyra-sig.lost .tx b { color: rgba(245,242,235,.5); }
  #cr-lyra-sig.echo { border-left-color: #b98cff; }
  #cr-lyra-sig.echo .av { border-color: #b98cff; box-shadow: 0 0 14px rgba(170,110,255,.7); }
  #cr-lyra-sig.echo .av img { filter: hue-rotate(220deg) saturate(1.4) brightness(.9); opacity: .85; }
  body.touch-ui #cr-lyra-sig { top: auto; bottom: calc(196px + env(safe-area-inset-bottom)); }
  @media (max-width: 900px) {
    #cr-lyra-sig { gap: 7px; padding: 4px 9px 4px 4px; }
    #cr-lyra-sig .av { width: 30px; height: 30px; }
    #cr-lyra-sig .bar { width: 64px; }
    #cr-lyra-sig .tx b { font-size: 9.5px; } #cr-lyra-sig .tx small { font-size: 8.5px; }
  }`;

  // cracks: more strokes the weaker she is (drawn on a 38x38 grid)
  const CRACKS = ['M19 0 L17 9 L21 14', 'M38 16 L29 18 L26 24', 'M4 31 L12 27 L15 20', 'M27 38 L25 30 L30 26', 'M0 12 L8 14 L10 9', 'M33 4 L28 11 L31 15'];
  const crackSvg = (n) => `<svg viewBox="0 0 38 38">${CRACKS.slice(0, n).map((d) => `<path d="${d}"/>`).join('')}</svg>`;

  // the weaker the signal, the more letters drop out (same letters every time for the same line)
  function glitch(text, sig) {
    if (sig >= 85 || !text) return text;
    const rate = Math.min(0.22, (85 - sig) / 85 * 0.24);
    let h = 7, out = '';
    for (let i = 0; i < text.length; i++) {
      h = (h * 31 + text.charCodeAt(i)) % 997;
      const c = text[i];
      out += (/[a-z]/i.test(c) && (h % 100) / 100 < rate) ? '_' : c;
    }
    return out;
  }

  const orig = { updateMMOWorld: GP.updateMMOWorld, storySpeak: GP.storySpeak };

  Object.assign(GP, {
    lyraSigZone() {
      const st = this.mmoState || {};
      const i = Math.max(0, Math.min(ORDER.length - 1, st.lyraStage || 0));
      return ORDER[i];
    },
    lyraSigValue() {
      if (this.mmoState && this.mmoState.endingChoice === 'shatter') return 100;
      return SIG[this.lyraSigZone()];
    },

    lyraSigEnsure() {
      if (this._lsig) return this._lsig;
      const st = document.createElement('style'); st.id = 'cr-lyra-sig-css'; st.textContent = CSS; document.head.appendChild(st);
      const el = document.createElement('div'); el.id = 'cr-lyra-sig';
      el.innerHTML = `<div class="av"><img src="${ICON}" alt=""/><span class="ck"></span></div><div class="tx"><b>LYRA</b><small></small><div class="bar"><i></i></div></div>`;
      document.body.appendChild(el);
      this._lsig = { el, shown: '', mote: null };
      return this._lsig;
    },

    lyraSigRender(drop) {
      const L = this.lyraSigEnsure(), el = L.el, z = this.lyraSigZone(), v = this.lyraSigValue();
      const lost = z === 'infernal' && v === 0, echo = z === 'citadel' && v < 100;
      el.style.setProperty('--s', (v / 100).toFixed(2));
      el.classList.toggle('lost', lost); el.classList.toggle('echo', echo); el.classList.toggle('low', !lost && v <= 50);
      el.querySelector('.tx b').textContent = lost ? 'LYRA — ?' : (echo ? 'LYRA · ECHO' : 'LYRA');
      el.querySelector('.tx small').textContent = lost ? 'SIGNAL LOST' : `SIGNAL ${v}%`;
      const cracks = lost ? 0 : Math.max(0, Math.min(6, Math.round((100 - v) / 14)));
      el.querySelector('.ck').innerHTML = cracks ? crackSvg(cracks) : '';
      if (drop) { el.classList.remove('drop'); void el.offsetWidth; el.classList.add('drop'); }
    },

    // place the frame under whatever sits top-left (minimap / tutorial pill), measured once it is on screen
    lyraSigPlace() {
      const L = this._lsig; if (!L || document.body.classList.contains('touch-ui')) return;
      const mm = document.getElementById('minimap-wrap') || document.getElementById('minimap-canvas');
      const r = mm && mm.getBoundingClientRect();
      if (r && r.height > 20 && r.left < window.innerWidth / 2) L.el.style.setProperty('--lsig-top', Math.round(r.bottom + 8) + 'px');
    },

    // a new zone reached: the signal drops, with a moment the player sees and hears
    lyraSigAdvance(zoneId) {
      const st = this.mmoState; if (!st) return;
      const i = ORDER.indexOf(zoneId); if (i < 0) return;
      const was = st.lyraStage || 0;
      if (i <= was) return;
      st.lyraStage = i;
      if (this.saveMMOState) this.saveMMOState();
      this.lyraSigRender(true);
      const v = this.lyraSigValue();
      const line = LINES[zoneId];
      setTimeout(() => {
        if (zoneId === 'infernal') {
          if (this.showLootToast) this.showLootToast("📡 Lyra's signal is gone.");
          if (this.addChatMessage) this.addChatMessage('Story', "Lyra's signal is gone. Only a gold mote follows you now.", 'sys-loot');
        } else {
          if (this.showLootToast) this.showLootToast(zoneId === 'citadel' ? "📡 Lyra's signal returns, changed." : `📡 Lyra's signal weakens · ${v}%`);
          if (line && this.storySpeak) this.storySpeak(this.player, line, { who: 'Lyra · over the rift', dur: 4.6 });
        }
        if (this.audio && this.audio.playSample) this.audio.playSample('ui_open', 0.6, 0.35);
      }, 2600);
    },

    // the gold mote that drifts beside you while her signal is lost (one tiny additive sprite)
    lyraSigMote(dt, on) {
      const L = this._lsig; if (!L) return;
      if (!on) { if (L.mote) L.mote.visible = false; return; }
      if (!L.mote) {
        const c = document.createElement('canvas'); c.width = c.height = 32;
        const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,214,120,.9)'); gr.addColorStop(1, 'rgba(255,190,90,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
        const mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
        L.mote = new THREE.Sprite(mat); L.mote.scale.set(0.55, 0.55, 1); L.moteT = 0;
        this.scene.add(L.mote);
      }
      const p = this.player, m = L.mote; L.moteT += dt;
      const side = (p.yaw || 0) + Math.PI / 2;
      const tx = p.pos.x + Math.sin(side) * 1.4, tz = p.pos.z + Math.cos(side) * 1.4;
      const ty = (p.pos.y || 0) + 1.6 + Math.sin(L.moteT * 2.1) * 0.18;
      m.visible = true;
      m.position.x += (tx - m.position.x) * Math.min(1, dt * 2.5);
      m.position.z += (tz - m.position.z) * Math.min(1, dt * 2.5);
      m.position.y += (ty - m.position.y) * Math.min(1, dt * 3);
      m.material.opacity = 0.55 + Math.sin(L.moteT * 3.3) * 0.25;
    },

    storySpeak(target, text, opts) {
      const o = opts || {};
      if (o.who && /^Lyra/.test(o.who) && this.mmoState && (this.mmoState.lyraStage || 0) > 0) text = glitch(text, this.lyraSigValue());
      return orig.storySpeak ? orig.storySpeak.call(this, target, text, o) : undefined;
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld ? orig.updateMMOWorld.apply(this, arguments) : undefined;
      try {
        const op = this.openingState ? this.openingState() : null;
        const met = !!(op && (op.lyraMet || op.met)) && !(this._op && !this._op.done);
        const show = !!(this.isInWorld && met && this.mmoState);
        if (show) {
          const L = this.lyraSigEnsure();
          if (this.currentZone && this.currentZone !== L.zone) { L.zone = this.currentZone; this.lyraSigAdvance(this.currentZone); }
          if (L.shown !== 'on') { L.shown = 'on'; L.el.classList.add('on'); this.lyraSigRender(false); setTimeout(() => this.lyraSigPlace(), 300); }
          L.placeT = (L.placeT || 0) - dt; if (L.placeT <= 0) { L.placeT = 3; this.lyraSigPlace(); }
          this.lyraSigMote(dt, this.lyraSigZone() === 'infernal' && this.lyraSigValue() === 0 && this.currentZone === 'infernal');
        } else if (this._lsig && this._lsig.shown === 'on') {
          this._lsig.shown = ''; this._lsig.el.classList.remove('on'); this.lyraSigMote(dt, false);
        }
      } catch (e) { if (!this._lsigErr) { this._lsigErr = true; console.warn('[lyrasig]', e); } }
      return r;
    }
  });

  window.CR_LYRA_SIG = { ORDER, SIG, glitch };
})();
