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
  const ICON = (typeof ASSET_ROOT !== 'undefined' ? ASSET_ROOT : 'assets/') + 'icons/portrait_lyra.webp';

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
  /* docked inside the quest panel: no floating box, nothing to overlap */
  #story-tracker #cr-lyra-sig { position: static; margin: 5px 0 6px; padding: 4px 6px 4px 4px; gap: 8px; background: rgba(255,255,255,.035); }
  #story-tracker #cr-lyra-sig .av { width: 28px; height: 28px; }
  #story-tracker #cr-lyra-sig .tx { flex: 1; min-width: 0; }
  #story-tracker #cr-lyra-sig .tx b, #story-tracker #cr-lyra-sig .tx small { display: inline; margin: 0; }
  #story-tracker #cr-lyra-sig .tx small { margin-left: 6px; }
  #story-tracker #cr-lyra-sig .bar { width: auto; }
  #story-tracker.collapsed #cr-lyra-sig, #story-tracker.folded #cr-lyra-sig { display: none !important; }
  body.touch-ui.cr-opb-on #story-tracker { margin-top: 90px !important; transition: margin-top .25s; }
  body.touch-ui #story-tracker #cr-lyra-sig { margin: 3px 0 4px; padding: 3px 4px 3px 3px; gap: 6px; }
  body.touch-ui #story-tracker #cr-lyra-sig .av { width: 22px; height: 22px; }
  body.touch-ui #story-tracker #cr-lyra-sig .tx b { font-size: 8.5px; letter-spacing: .12em; }
  body.touch-ui #story-tracker #cr-lyra-sig .tx small { font-size: 8px; letter-spacing: .06em; margin-left: 4px; }
  body.touch-ui #story-tracker #cr-lyra-sig .bar { margin-top: 2px; }
  #cr-lyra-sig.lost .av::after { font-size: 13px; }`;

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

  // ---------------------------------------------------------------------------
  // Signal Fragments: one hidden shard of Lyra's signal per zone (Meadows → Infernal).
  // Optional, off the quest path, near one of the zone's scout sites. Find all 7 and the
  // Citadel ending offers a third path: pull Lyra back. Found later? You can still bring her back.
  // ---------------------------------------------------------------------------
  const FRAG_ZONES = ORDER.slice(0, 7);
  const FRAG_CSS = `
  #cr-lyra-sig .fr { display: block; margin-top: 3px; font: 700 9px 'Plus Jakarta Sans', sans-serif; letter-spacing: .1em; color: #c9a2ff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #cr-lyra-sig .fr.got { color: #f3d98a; }
  body.touch-ui #story-tracker #cr-lyra-sig .fr { font-size: 8px; margin-top: 2px; }
  #cr-lyra-intro { position: fixed; left: 50%; top: 22%; transform: translateX(-50%); z-index: 60; pointer-events: none; text-align: center; opacity: 0;
    padding: 14px 26px; background: radial-gradient(ellipse at center, rgba(20,12,36,.9), rgba(10,8,20,.0) 75%); color: #f5f2eb; transition: opacity .5s; }
  #cr-lyra-intro.on { opacity: 1; }
  #cr-lyra-intro .k { font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .3em; color: #c9a2ff; }
  #cr-lyra-intro .t { margin: 6px 0 4px; font: 700 clamp(18px, 2.6vw, 26px) 'Cinzel', serif; letter-spacing: .12em; color: #f1dfae; text-shadow: 0 0 18px rgba(185,140,255,.7); }
  #cr-lyra-intro .s { font: 600 12.5px 'Plus Jakarta Sans', sans-serif; color: rgba(245,242,235,.85); }
  #cr-lyra-sig.near { border-left-color: #c9a2ff; animation: lsigNear 1.1s ease-in-out infinite; }
  @keyframes lsigNear { 50% { box-shadow: 0 0 18px rgba(185,140,255,.55); } }
  #cr-lyra-sig.revived { border-left-color: #f3d98a; }
  #cr-lyra-sig.revived .av { border-color: #f3d98a; box-shadow: 0 0 16px rgba(255,214,120,.8); }
  #cr-story-ending .opt.lyra { grid-column: 1 / -1; }
  #cr-story-ending .opt.locked { cursor: default; opacity: .55; filter: grayscale(.6); }
  #cr-story-ending .opt.locked:hover { transform: none; box-shadow: none; }
  #cr-story-ending .opts.one { grid-template-columns: 1fr 1fr; }
  @media (max-width: 900px) { #cr-lyra-sig .fr { font-size: 8px; } }`;
  const fragHash = (s) => { let h = 17; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100003; return h; };

  const orig = { updateMMOWorld: GP.updateMMOWorld, storySpeak: GP.storySpeak, storyOpenEndingChoice: GP.storyOpenEndingChoice, storyLyraIntegrity: GP.storyLyraIntegrity, drawQuestMarkers: GP.drawQuestMarkers };

  Object.assign(GP, {
    lyraSigZone() {
      const st = this.mmoState || {};
      const i = Math.max(0, Math.min(ORDER.length - 1, st.lyraStage || 0));
      return ORDER[i];
    },
    lyraSigValue() {
      if (this.mmoState && (this.mmoState.endingChoice === 'shatter' || this.mmoState.lyraRevived)) return 100;
      return SIG[this.lyraSigZone()];
    },

    lyraSigEnsure() {
      if (this._lsig) return this._lsig;
      const st = document.createElement('style'); st.id = 'cr-lyra-sig-css'; st.textContent = CSS + FRAG_CSS; document.head.appendChild(st);
      const el = document.createElement('div'); el.id = 'cr-lyra-sig';
      el.innerHTML = `<div class="av"><img src="${ICON}" alt=""/><span class="ck"></span></div><div class="tx"><b>LYRA</b><small></small><div class="bar"><i></i></div><small class="fr"></small></div>`;
      document.body.appendChild(el);
      this._lsig = { el, shown: '', mote: null };
      this.lyraSigDock();
      return this._lsig;
    },

    lyraSigRender(drop) {
      const L = this.lyraSigEnsure(), el = L.el, z = this.lyraSigZone(), v = this.lyraSigValue();
      const rev = !!(this.mmoState && this.mmoState.lyraRevived);
      const lost = !rev && z === 'infernal' && v === 0, echo = !rev && z === 'citadel' && v < 100;
      el.title = rev ? 'Lyra can join your squad.' : lost ? 'The signal from the Bastion has gone silent.' : echo ? 'A memory of Lyra echoes through the throne.' : 'Lyra guards the Bastion. Use AI Squad to summon her echo.';
      el.classList.toggle('revived', rev);
      const fr = el.querySelector('.tx .fr');
      if (fr) { const t = this.lyraFragLine(); fr.textContent = t.text; fr.classList.toggle('got', t.got); L.frText = t.text; }
      el.style.setProperty('--s', (v / 100).toFixed(2));
      el.classList.toggle('lost', lost); el.classList.toggle('echo', echo); el.classList.toggle('low', !lost && v <= 50);
      el.querySelector('.tx b').textContent = rev ? 'LYRA · RESTORED' : (lost ? 'LYRA — ?' : (echo ? 'LYRA · ECHO' : 'LYRA'));
      el.querySelector('.tx small').textContent = lost ? 'SIGNAL LOST' : `SIGNAL ${v}%`;
      const cracks = lost ? 0 : Math.max(0, Math.min(6, Math.round((100 - v) / 14)));
      el.querySelector('.ck').innerHTML = cracks ? crackSvg(cracks) : '';
      if (drop) { if (!el.classList.contains('drop')) {
          el.classList.add('drop');
          setTimeout(() => el.classList.remove('drop'), 925);
        } }
    },

    // place the frame under whatever sits top-left (minimap / tutorial pill), measured once it is on screen
    // keep the frame inside the quest panel (above the quest list), never floating over it
    lyraSigDock() {
      const L = this._lsig; if (!L) return;
      const tr = document.getElementById('story-tracker'), body = document.getElementById('story-tracker-body');
      if (tr && body && L.el.parentNode !== tr) tr.insertBefore(L.el, body);
    },

    lyraSigPlace() {
      if (this._lsig && this._lsig.el.parentNode && this._lsig.el.parentNode.id === 'story-tracker') return;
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
        if (this.mmoState !== st || !this.isInWorld || this.currentZone !== zoneId ||
            this.lyraSigZone() !== zoneId || st.lyraRevived || st.endingChoice) return;
        if (zoneId === 'infernal') {
          if (this.showLootToast) this.showLootToast("Lyra's signal is gone.");
          if (this.addChatMessage) this.addChatMessage('Story', "Lyra's signal is gone. Only a gold mote follows you now.", 'sys-loot');
        } else {
          if (this.showLootToast) this.showLootToast(zoneId === 'citadel' ? "The throne carries an echo of Lyra." : `Lyra's signal weakens · ${v}%`);
          if (line && this.storySpeak) this.storySpeak(this.player, line, { who: zoneId === 'citadel' ? 'Throne · Lyra’s echo' : 'Lyra · over the rift', dur: 4.6 });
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

    // ---- Signal Fragments -------------------------------------------------------------
    lyraFrags() { const st = this.mmoState; if (!st) return {}; if (!st.lyraFrags || typeof st.lyraFrags !== 'object') st.lyraFrags = {}; return st.lyraFrags; },
    // the quest-panel line: what this zone's fragment is doing right now
    lyraFragLine() {
      const st = this.mmoState || {}, n = this.lyraFragCount(), L = this._lsig || {}, zid = this.currentZone;
      if (st.lyraRevived) return { text: '◆ 7/7 · Lyra restored', got: true };
      if (!FRAG_ZONES.includes(zid)) return { text: `◆ Fragments ${n}/7`, got: n >= 7 };
      if (this.lyraFrags()[zid]) return { text: `◆ Found here ✓ · ${n}/7`, got: true };
      if (L.near && L.fragDist !== undefined) return { text: `◆ Fragment NEARBY · ${Math.round(L.fragDist)} m`, got: false };
      return { text: `◆ Fragment here: not found · ${n}/7`, got: false };
    },

    lyraFragCount() { const f = this.lyraFrags(); return FRAG_ZONES.filter((z) => f[z]).length; },

    // where a zone's fragment rests: 20-28 m off one of its scout sites, leaning toward the zone centre
    lyraFragPos(zoneId) {
      const wg = this.worldGen, z = wg && wg.zoneById && wg.zoneById[zoneId];
      if (!z || !z.sites || !z.sites.length || !z.center) return null;
      const h = fragHash(zoneId), site = z.sites[h % z.sites.length];
      if (!site) return null;
      let dx = z.center[0] - site[0], dz = z.center[1] - site[1];
      const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
      const a0 = ((h % 80) - 40) * Math.PI / 180, d0 = 20 + (h % 9);
      const hy = (x, zz) => (this.terrainVisualHeight ? this.terrainVisualHeight(x, zz) : 0);
      const wl = this.waterLevel !== undefined ? this.waterLevel : -2;
      // first dry spot: the hashed one, then swing around the site, then the site itself
      for (let k = 0; k < 10; k++) {
        const a = a0 + (k ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.7 : 0), d = k < 6 ? d0 : 14;
        const x = site[0] + (dx * Math.cos(a) - dz * Math.sin(a)) * d;
        const zz = site[1] + (dx * Math.sin(a) + dz * Math.cos(a)) * d;
        const y = hy(x, zz);
        if (y > wl + 0.6) return new THREE.Vector3(x, y, zz);
      }
      return new THREE.Vector3(site[0], hy(site[0], site[1]), site[1]);
    },

    lyraFragMesh() {
      const L = this._lsig;
      if (L.frag) return L.frag;
      const g = new THREE.Group();
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: 0xd4b4ff }));
      shard.scale.set(0.75, 1.5, 0.75);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshBasicMaterial({ color: 0xfff1c4 }));
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 70, 6, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xc08cff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
      beam.position.y = 34;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 24),
        new THREE.MeshBasicMaterial({ color: 0xc9a2ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = -1.2;
      g.add(ring);
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const cx = c.getContext('2d'), gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(200,160,255,.8)'); gr.addColorStop(1, 'rgba(160,110,255,0)');
      cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.set(2.6, 2.6, 1);
      g.add(shard, core, beam, glow);
      g.userData = { shard, beam, ring, t: 0 };
      g.visible = false;
      this.scene.add(g);
      L.frag = g;
      return g;
    },

    lyraFragTick(dt) {
      const L = this._lsig, st = this.mmoState, p = this.player;
      if (!L || !st || !p || !p.pos) return;
      const zid = this.currentZone, f = this.lyraFrags();
      if (L.lastZone !== zid) { const prev = L.lastZone; L.lastZone = zid; if (prev) this.lyraFragLeft(prev, zid); this.lyraSigRender(false); }
      const want = FRAG_ZONES.includes(zid) && !f[zid] && !st.lyraRevived;
      if (!want) {
        if (L.frag) L.frag.visible = false;
        if (L.near) { L.near = false; L.el.classList.remove('near'); this.lyraSigRender(false); }
        return;
      }
      if (L.fragZone !== zid) {
        L.fragZone = zid; L.fragPos = this.lyraFragPos(zid);
        L.hinted = L.hinted || {};
        if (L.fragPos && !L.hinted[zid]) {
          L.hinted[zid] = true;
          setTimeout(() => { if (this.addChatMessage && this.currentZone === zid) this.addChatMessage('Story', 'Something in this zone hums on Lyra\'s frequency. Look for a violet light near a scout site.', 'sys-loot'); }, 5200);
        }
      }
      if (!L.fragPos) return;
      const m = this.lyraFragMesh(), u = m.userData;
      u.t += dt;
      m.visible = true;
      m.position.set(L.fragPos.x, L.fragPos.y + 1.3 + Math.sin(u.t * 1.8) * 0.18, L.fragPos.z);
      u.shard.rotation.y += dt * 1.4;
      u.beam.material.opacity = 0.45 + Math.sin(u.t * 2.4) * 0.12;
      const rs = 1 + (u.t * 0.6 % 1) * 0.8; u.ring.scale.set(rs, rs, rs); u.ring.material.opacity = 0.6 * (1 - (u.t * 0.6 % 1));
      const d = Math.hypot(p.pos.x - L.fragPos.x, p.pos.z - L.fragPos.z);
      const near = d < 80;
      L.fragDist = d;
      if (near !== !!L.near) { L.near = near; L.el.classList.toggle('near', near); this.lyraSigRender(false); }
      else if (near) { L.frT = (L.frT || 0) - dt; if (L.frT <= 0) { L.frT = 0.5; const fr = L.el.querySelector('.tx .fr'), t = this.lyraFragLine(); if (fr && t.text !== L.frText) { fr.textContent = t.text; L.frText = t.text; } } }
      if (d < 2.6 && !p.dead) this.lyraFragCollect(zid);
    },

    lyraZoneName(id) { const z = this.worldGen && this.worldGen.zoneById && this.worldGen.zoneById[id]; return (z && z.name) || id; },

    // walked out of a zone without its fragment / about to reach the Citadel short of 7
    lyraFragLeft(prev, next) {
      const st = this.mmoState, L = this._lsig; if (!st || st.lyraRevived || !L) return;
      const f = this.lyraFrags();
      L.reminded = L.reminded || {};
      if (next === 'citadel') {
        if (L.reminded.citadel) return; L.reminded.citadel = true;
        const missing = FRAG_ZONES.filter((z) => !f[z]);
        if (!missing.length) return;
        const names = missing.map((z) => this.lyraZoneName(z)).join(', ');
        setTimeout(() => {
          if (this.showLootToast) this.showLootToast(`◆ Lyra's fragments ${7 - missing.length}/7`);
          if (this.addChatMessage) this.addChatMessage('Story', `◆ ${missing.length} of Lyra's fragments are still out there: ${names}. Without all 7 you cannot bring her back.`, 'sys-loot');
          if (this.storySpeak) this.storySpeak(this.player, 'Parts of me are still scattered behind you... I can feel them.', { who: 'Lyra · over the rift', dur: 4.6 });
        }, 4200);
        return;
      }
      if (!FRAG_ZONES.includes(prev) || f[prev] || L.reminded[prev]) return;
      if (!this.lyraFragPos(prev)) return;
      L.reminded[prev] = true;
      setTimeout(() => { if (this.storySpeak) this.storySpeak(this.player, `I can still feel a piece of me back in ${this.lyraZoneName(prev)}...`, { who: 'Lyra · over the rift', dur: 4.4 }); }, 3600);
    },

    // first time the frame appears after the prologue: say plainly what the fragments are
    lyraFragIntro() {
      const st = this.mmoState; if (!st || st.lyraFragIntro || st.lyraRevived) return;
      // phones: wait until the first hunt is done; right after the opening fight the hunt banner, Lyra's line and this
      // card all landed on top of each other on a narrow screen
      const ready = () => {
        const op = this.openingState?.();
        if (this.mmoState !== st || !this.isInWorld || this.isAnyModalOpen || this.holdEpisodeNotices?.()) return false;
        if (this._wbWait != null || this._lv || this._cvS || window.crCardQ?.busy?.() ||
            document.querySelector('#cr-wb-card, body.cr-boss-hud-on')) return false;
        if (op?.mq && (op.mq.s !== 'done' || this.mqWatchPending?.())) return false;
        return !document.body.classList.contains('touch-ui') || !op?.v2 || (op.stage || 0) >= 4;
      };
      if (!ready()) {
        if (!this._fragWait) this._fragWait = setInterval(() => {
          if (this.mmoState === st && !ready()) return;
          clearInterval(this._fragWait); this._fragWait = null;
          if (this.isInWorld) this.lyraFragIntro();
        }, 2000);
        return;
      }
      if (this._fragPending === st) return;
      this._fragPending = st;
      setTimeout(() => {
        if (this._fragPending !== st) return;
        this._fragPending = null;
        if (this.mmoState !== st || st.lyraRevived) return;
        if (!ready()) { this.lyraFragIntro(); return; }
        st.lyraFragIntro = 1;
        this.saveMMOState?.();
        if (this.storySpeak) this.storySpeak(this.player, "As I fade, pieces of my signal will scatter, one in every land. Find the violet light. Bring me back.", { who: 'Lyra · over the rift', dur: 6 });
        let el = document.getElementById('cr-lyra-intro');
        if (!el) { el = document.createElement('div'); el.id = 'cr-lyra-intro'; document.body.appendChild(el); }
        el.innerHTML = '<div class="k">◆ NEW · SIDE GOAL ◆</div><div class="t">Lyra\'s Signal Fragments</div><div class="s">One is hidden in every zone. Find all 7 to bring her back.</div>';
        el.classList.add('on');
        setTimeout(() => el.classList.remove('on'), 5200);
        if (this.addChatMessage) this.addChatMessage('Story', "◆ New side goal: Lyra's Signal Fragments. One violet light is hidden in each zone; your quest panel shows when you're close.", 'sys-loot');
      }, 9000);
    },

    // minimap: a violet diamond once you are within 80 m of this zone's fragment
    drawQuestMarkers(dot, full) {
      const r = orig.drawQuestMarkers ? orig.drawQuestMarkers.apply(this, arguments) : undefined;
      const L = this._lsig;
      if (L && L.near && L.fragPos && L.frag && L.frag.visible) dot(L.fragPos.x, L.fragPos.z, '#c9a2ff', 4, '◆');
      return r;
    },

    lyraFragCollect(zid) {
      const f = this.lyraFrags(), L = this._lsig;
      if (f[zid]) return;
      f[zid] = Date.now();
      const n = this.lyraFragCount();
      if (this.saveMMOState) this.saveMMOState();
      if (L && L.frag) {
        if (this.vfxPillar) this.vfxPillar(L.frag.position.clone(), 6, 0.9, 0xb98cff, 0xffffff, 0);
        L.frag.visible = false;
      }
      if (L) { L.near = false; L.fragDist = undefined; L.el.classList.remove('near'); }
      this.lyraSigRender(true);
      if (this.showLootToast) this.showLootToast(`◆ Signal Fragment ${n}/7`);
      if (!this.audio?.playFeedback?.('p5_fragment', .33)) this.audio?.playSpell?.('ult');
      const line = n >= 7 ? "...all of me. I can hear you clearly now. Come find me at the Citadel."
        : (n === 1 ? 'That light... it was a piece of me. Find the others?' : `Another piece of me. ${7 - n} more out there.`);
      setTimeout(() => { if (this.storySpeak) this.storySpeak(this.player, line, { who: 'Lyra · over the rift', dur: 4.6 }); }, 900);
      if (this.addChatMessage) this.addChatMessage('Story', `◆ Signal Fragment found (${n}/7).${n >= 7 ? ' Lyra can be brought back.' : ''}`, 'sys-loot');
      const st = this.mmoState;
      if (n >= 7 && st && st.endingChoice && !st.lyraRevived && !st.lyraLetGo) setTimeout(() => this.lyraOfferRevive(), 6200);
    },

    // found the last piece after the Citadel ending: offer the choice on its own
    lyraOfferRevive() {
      const ui = this.storyEnsureUI ? this.storyEnsureUI() : null;
      const box = ui && ui.ending; if (!box) return;
      box.innerHTML = `<div class="box">
        <div class="k">LYRA'S SIGNAL · 7/7 FRAGMENTS</div>
        <h2>Every Piece of Her</h2>
        <p>The seven fragments hum together in your hand. Through the Rift, faint but whole, Lyra is listening.</p>
        <div class="opts one">
          <button type="button" class="opt" data-l="pull" style="--c:#f3d98a"><b>Pull Lyra Back</b><span>Spend the fragments to rebuild her signal. She can join your squad again, fully herself.</span><em>Title "Keeper of the Signal"</em></button>
          <button type="button" class="opt" data-l="rest" style="--c:#8fa3c8"><b>Let Her Rest</b><span>Keep the Rift sealed. Her last words stay with you.</span><em>Your ending stays as it is</em></button>
        </div></div>`;
      box.classList.add('on');
      box.querySelectorAll('.opt').forEach((b) => { b.onclick = () => {
        box.classList.remove('on');
        if (b.dataset.l === 'pull') this.lyraRevive(false);
        else { if (this.mmoState) this.mmoState.lyraLetGo = true; if (this.saveMMOState) this.saveMMOState(); this.storySpeak && this.storySpeak(this.player, 'Rest now, Lyra. I remember for both of us.', { dur: 4.5 }); }
      }; });
    },

    lyraRevive(fromEnding) {
      const st = this.mmoState; if (!st) return;
      if (fromEnding && (!st.endingPending || st.endingChoice || this.lyraFragCount() < 7)) return;
      if (fromEnding) delete st.endingPending;
      st.lyraRevived = true;
      if (fromEnding) {
        st.endingChoice = 'revive';
        window.CR_PROGRESS?.('ending');
        st.title = 'Keeper of the Signal';
        if (this.player) { this.player.gold = (this.player.gold || 0) + 250; this.player.shards = (this.player.shards || 0) + 15; }
      } else if (!st.title) st.title = 'Keeper of the Signal';
      if (this.saveMMOState) this.saveMMOState();
      if (this.updateHUDAndMinimap) this.updateHUDAndMinimap();
      if (this.setSkyRiftState) this.setSkyRiftState({ mode: 1.0, scale: 1.15 });
      if (this.triggerSkyRiftStrike) this.triggerSkyRiftStrike(1.2);
      if (this.storySetDome) this.storySetDome(false, 0);
      const ly = this.aiAllies && this.aiAllies[0];
      if (ly?.isLyraEcho) { ly.name = 'Lyra'; ly.isLyraEcho = false; this.updatePartyRosterUI?.(); }
      if (ly && this.storyApplyLyraDecay) { if (this._slState) this._slState.fadingApplied = -1; this.storyApplyLyraDecay(ly, 1.0); }
      if (this.vfxPillar && this.player) this.vfxPillar(this.player.pos.clone(), 14, 1.3, 0xffd56b, 0xffffff, 0);
      this.lyraSigRender(true);
      this.updateStoryTrackerUI?.();
      const speak=()=>setTimeout(() => { if (this.mmoState===st && this.storySpeak) this.storySpeak(ly || this.player, "You found every piece of me... I'm home. Let's go see the dawn.", { who: 'Lyra', dur: 5.5 }); }, 1200);
      if(!fromEnding||!this.cineEnding?.('revive',speak))speak();
      if (this.addChatMessage) this.addChatMessage('Chronicle', `💛 Lyra restored${fromEnding ? ' · Ending: Keeper of the Signal (+250 Gold, +15 Shards)' : ''}`, 'sys-boss');
    },

    storyLyraIntegrity(zoneId) {
      if (this.mmoState && this.mmoState.lyraRevived) return 1.0;
      // Backtracking must not restore the companion while her HUD still
      // reads SIGNAL LOST. Preserve explicit zone and scene previews.
      if (!zoneId && !this._storyZoneOverride && this.mmoState?.lyraStage) return this.lyraSigValue() / 100;
      return orig.storyLyraIntegrity ? orig.storyLyraIntegrity.apply(this, arguments) : 1.0;
    },

    // the Citadel ending gets a third card: pull Lyra back (locked until 7/7 fragments)
    storyOpenEndingChoice() {
      const r = orig.storyOpenEndingChoice ? orig.storyOpenEndingChoice.apply(this, arguments) : undefined;
      try {
        const box = this._slUi && this._slUi.ending, opts = box && box.querySelector('.opts');
        if (!opts || opts.querySelector('.opt.lyra')) return r;
        const n = this.lyraFragCount(), ok = n >= 7;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'opt lyra' + (ok ? '' : ' locked'); b.style.setProperty('--c', '#f3d98a');
        b.innerHTML = ok
          ? '<b>Pull Lyra Back</b><span>Your seven Signal Fragments burn gold. Rebuild her signal and bring her home, whole. The Rift closes behind her.</span><em>Reward: Dawn Sky · Title "Keeper of the Signal" · 250 gold · 15 shards</em>'
          : `<b>Pull Lyra Back · ${n}/7</b><span>Not enough of her signal survives. Each land before the Citadel holds one fragment near a scout site. Find all 7 and you can still bring her back after this.</span>`;
        if (ok) b.onclick = () => { box.classList.remove('on'); this.lyraRevive(true); };
        else b.disabled = true;
        opts.appendChild(b);
      } catch (e) { console.warn('[lyrasig] ending', e); }
      return r;
    },

    storySpeak(target, text, opts) {
      const o = opts || {};
      if (o.who && /^Lyra/.test(o.who) && this.mmoState && (this.mmoState.lyraStage || 0) > 0) text = glitch(text, this.lyraSigValue());
      return orig.storySpeak ? orig.storySpeak.call(this, target, text, o) : undefined;
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld ? orig.updateMMOWorld.apply(this, arguments) : undefined;
      try {
        const ob = document.body.classList.contains('touch-ui') && document.getElementById('cr-op-banner');
        const opb = !!(ob && ob.classList.contains('on'));
        if (opb !== !!this._lsigOpb) { this._lsigOpb = opb; document.body.classList.toggle('cr-opb-on', opb); }
        const op = this.openingState ? this.openingState() : null;
        const met = !!(op && (op.lyraMet || op.met)) && !(this._op && !this._op.done);
        const show = !!(this.isInWorld && met && this.mmoState);
        if (show) {
          const L = this.lyraSigEnsure();
          if (this.currentZone && this.currentZone !== L.zone) { L.zone = this.currentZone; this.lyraSigAdvance(this.currentZone); }
          if (L.shown !== 'on') { L.shown = 'on'; L.el.classList.add('on'); this.lyraSigRender(false); this.lyraFragIntro(); }
          L.placeT = (L.placeT || 0) - dt; if (L.placeT <= 0) { L.placeT = 3; this.lyraSigDock(); }
          this.lyraFragTick(dt);
          this.lyraSigMote(dt, this.lyraSigZone() === 'infernal' && this.lyraSigValue() === 0 && this.currentZone === 'infernal');
        } else if (this._lsig && this._lsig.shown === 'on') {
          this._lsig.shown = ''; this._lsig.el.classList.remove('on'); this.lyraSigMote(dt, false); if (this._lsig.frag) this._lsig.frag.visible = false;
        }
      } catch (e) { if (!this._lsigErr) { this._lsigErr = true; console.warn('[lyrasig]', e); } }
      return r;
    }
  });

  window.CR_LYRA_SIG = { ORDER, SIG, glitch };
})();
