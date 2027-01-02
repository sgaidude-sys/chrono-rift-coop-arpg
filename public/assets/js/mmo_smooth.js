/* =============================================================================
 * Chrono-Rift  -  SMOOTH FIRST SIGHT
 *
 *  A monster, effect or prop that has never been on screen needs its shader linked and
 *  its textures sent to the GPU. three r128 does both inside the frame, which froze the
 *  game for 60-300 ms each time. The renderer (tools/build_three_prelink.js) can now let
 *  a new object wait a few frames instead; this file says when that is allowed: only for
 *  the live world's own camera, only while the player is actually playing. Films,
 *  portraits and full-screen passes prepare everything up front as before. Behind a travel
 *  loading screen (mmo_loadveil.js sets S.veil) nothing waits for the driver at all, so the
 *  screen itself keeps moving.
 *  ?smooth=0 restores the old behaviour.   window.CR_SMOOTH shows the counters.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || new URLSearchParams(location.search).get('smooth') === '0') return;
  // Bone numbers arrive as small integers. D3D cannot read those as the float attribute r128
  // declares, so the driver rebuilt the vertex shader at the first draw of every rigged model
  // (about 70 ms each, on the GPU's main thread). As floats they match what was linked.
  const BG = THREE.BufferGeometry.prototype, set = BG.setAttribute, made = new WeakMap();
  BG.setAttribute = function (name, a) {
    if (name === 'skinIndex' && a && !((a.isInterleavedBufferAttribute ? a.data.array : a.array) instanceof Float32Array)) {
      let f = made.get(a);
      if (!f) {
        const n = a.count, k = a.itemSize, out = new Float32Array(n * k);
        if (!a.isInterleavedBufferAttribute) out.set(a.array.subarray(0, n * k));
        else for (let i = 0; i < n; i++) { const o = i * a.data.stride + a.offset; for (let j = 0; j < k; j++) out[i * k + j] = a.data.array[o + j]; }
        f = new THREE.BufferAttribute(out, k); f.name = a.name; made.set(a, f);
      }
      a = f;
    }
    return set.call(this, name, a);
  };
  const GP = ChronoRiftCoOpGame.prototype, S = window.CR_SMOOTH = { stats: null, live: false, veil: false };
  function hook(g) {
    const r = g.renderer;
    if (!r || !r.linkReady || r._crSmooth) return;
    r._crSmooth = true; S.stats = r.linkStats;
    const draw = r.render;
    const wrapped = function (scene, camera) {
      const was = r.linkLater, veil = r.linkVeil, world = scene === g.scene && camera === g.camera;
      r.linkLater = (S.live || S.veil) && world;
      r.linkVeil = S.veil && world ? 2 : 0;
      try { return draw.apply(this, arguments); } finally { r.linkLater = was; r.linkVeil = veil; }
    };
    wrapped._crProfileWrapped = draw._crProfileWrapped;
    r.render = wrapped;
  }
  // The browser builds its own drawing programs the first time a glow, a gradient title or a masked
  // panel is painted (50-130 ms each, once per computer). Paint one of each under a loading screen.
  const LOOKS = ['text-shadow:0 1px 3px #000,0 1px 8px #000', 'text-shadow:0 0 18px #fc6,0 2px 4px #000', 'text-shadow:0 0 40px #8cf', 'filter:drop-shadow(0 2px 6px #000)', 'filter:brightness(1.4) saturate(1.2)', 'filter:grayscale(1)', 'filter:blur(6px)',
    'background:linear-gradient(90deg,transparent,#000a 20%,#000a 80%,transparent)', 'background:radial-gradient(circle,#fc6,transparent 70%)', 'background:linear-gradient(#ffe9b0,#c8923a);-webkit-background-clip:text;color:transparent',
    'background:conic-gradient(#fc6 40%,#0004 0);border-radius:50%', 'box-shadow:0 0 24px #fc6,inset 0 0 18px #000;border-radius:14px', 'border:1px solid #fc68;border-radius:9px;box-shadow:0 8px 30px #000a', 'backdrop-filter:blur(8px);background:#0008;border-radius:12px',
    '-webkit-mask:linear-gradient(90deg,transparent,#000 30%,transparent);background:#fc6', 'mix-blend-mode:screen;background:radial-gradient(circle,#fff,transparent)', 'opacity:.5;transform:rotate(3deg);background:#123;border-radius:6px', 'font-size:76px;letter-spacing:.2em;text-shadow:0 0 30px #fc6'];
  // The rest is not about looks but about strokes. The browser prepares one program per mix of paint, see-through, shape
  // and rounded clip, and stops 100-280 ms for each: a glowing bar whose end slides through its rounded corner, a
  // dial fading out, loot dimming. Two dozen such mixes were spread over a session, most of them met mid-fight.
  // So draw every mix there is once, as tiny cells, all together under the first loading screen.
  const PAINT = ['#c84', '#c848', 'linear-gradient(90deg,#a63,#fe8)', 'linear-gradient(90deg,#0000,#fe8)', 'linear-gradient(90deg,#a63,#fe8,#111,#fff,#a22,#2af)', 'linear-gradient(90deg,#0000,#fe8,#111,#fff,#a22,#0000)',
    'radial-gradient(circle,#fff,#a63)', 'radial-gradient(circle,#fff,#0000)', 'radial-gradient(circle,#fff,#fe8,#a63,#a22,#200,#0000)', 'repeating-linear-gradient(45deg,#000 0 3px,#fff3 3px 6px)', 'conic-gradient(#fff,#0000)', 'conic-gradient(#fc6 40%,#0008 0)',
    'url(assets/icons/skill_ranger_4.webp) center/cover'];
  const SHAPE = ['', 'transform:translate(.37px,.41px) scaleX(.637)', 'transform:scaleX(.985)', 'right:1px', 'border-radius:4px', 'border-radius:50%', 'transform:rotate(9deg)'];
  const CLIP = ['', 'overflow:hidden', 'overflow:hidden;border-radius:5px'];
  const EDGE = ['box-shadow:0 0 8px #fc6', 'box-shadow:0 0 0 2px #fc6', 'box-shadow:inset 0 0 8px #fc6', 'box-shadow:inset 0 0 0 2px #fc6', 'box-shadow:0 0 8px #fc6,inset 0 0 8px #0008', 'border:1px solid #fc68', 'border:1px solid #fc6;border-bottom-color:#a22', 'border-top:2px solid #fc6', 'border:1px dashed #fc6', 'border:1.5px solid #fc6;border-left:4px solid #fc6;background:#111c', 'border:1px solid #fc68;border-left:3px solid #fc6',
    'background:#c84;filter:drop-shadow(0 0 4px #fc6)', 'background:#c84;filter:brightness(1.4)', 'background:#c84;filter:grayscale(1) brightness(.5)', 'background:#c84;filter:blur(3px)', 'background:#c84;filter:hue-rotate(40deg) saturate(1.4)', 'background:#c84;-webkit-mask:linear-gradient(90deg,#0000,#000)', 'background:#c84;-webkit-mask:radial-gradient(#000,#0000)',
    'background:#c84;clip-path:polygon(0 0,100% 20%,80% 100%)', 'background:#c84;mix-blend-mode:screen', 'background:#c84;mix-blend-mode:overlay'];
  const TYPE = ['', 'text-shadow:0 1px 2px #000', '-webkit-text-stroke:1px #000', 'background:linear-gradient(#fff,#a63);-webkit-background-clip:text;color:transparent', 'opacity:.6', 'text-decoration:line-through'];
  // What the list above cannot guess, the game's own style sheets know: one sample of every distinct mix they use.
  // A rule is drawn stroke by stroke (each gradient, each shadow, the border), so it is the strokes that are counted.
  function fromSheets() {
    const seen = new Set(), out = [];
    const tidy = (v) => v.replace(/#[0-9a-f]+\b|rgba?\([^)]*\)|transparent|var\([^)]*\)/gi, (c) => (/^#(.{3}|.{6})$|^rgb\(|^var|,\s*1\)$/i.test(c) ? 'C' : 'A')).replace(/-?[\d.]+(px|em|rem|vw|vh|%|deg|turn|s)?/g, (n) => (parseFloat(n) ? '1' : '0'));
    const split = (v) => { const a = []; let d = 0, at = 0; for (let i = 0; i < v.length; i++) { if (v[i] === '(') d++; else if (v[i] === ')') d--; else if (v[i] === ',' && !d) { a.push(v.slice(at, i).trim()); at = i + 1; } } a.push(v.slice(at).trim()); return a; };
    const add = (key, css) => { if (seen.has(key) || out.length >= 300) return; seen.add(key); out.push(css.replace(/"/g, "'").replace(/</g, '')); };
    const BG = 'background:#c84;';
    const rule = (st) => {
      const get = (k) => { const v = st.getPropertyValue(k); return !v || /^(none|initial|inherit|unset|normal)$/.test(v) || /url\(/.test(v) ? '' : v; };
      const rad = get('border-radius'), round = rad && parseFloat(rad) ? (/%|9{2,}/.test(rad) ? '50%' : '5px') : '0', R = `border-radius:${round};`;
      const stops = (g) => g.replace(/^([a-z-]+\().*$/s, '$1') + Math.min(3, Math.ceil(split(g.slice(g.indexOf('(') + 1, -1)).length / 4)) + (/A/.test(tidy(g)) ? 'A' : '') + (/\d(px|%)?\s+[\d.]+(px|%)/.test(g) ? 'h' : '');
      for (const g of split(get('background-image'))) if (/gradient\(/.test(g)) add('g' + stops(g) + round, R + 'background:' + g);
      for (const k of ['box-shadow', 'text-shadow']) for (const v of split(get(k))) if (v) add(k + tidy(v) + (k[0] === 'b' ? round : ''), `${R}${k}:${v}`);
      const edge = ['top', 'right', 'bottom', 'left'].map((e) => get('border-' + e)); if (edge.some((e) => e && !/^0/.test(e))) {
        const kinds = edge.map((e) => e || '0'); add('b' + kinds.map((e) => (kinds.indexOf(e) + (/A/.test(tidy(e)) ? 'A' : '') + (/^0/.test(e) ? '0' : '') + (/dashed|dotted|double/.exec(e) || ''))).join() + round, R + edge.map((e, i) => (e ? `border-${['top', 'right', 'bottom', 'left'][i]}:${e}` : '')).filter(Boolean).join(';'));
      }
      for (const k of ['filter', '-webkit-mask-image', 'mask-image', 'clip-path', 'mix-blend-mode', '-webkit-text-stroke', 'outline']) { const v = get(k); if (v) add(k + (k === 'filter' || k === 'mix-blend-mode' ? tidy(v) : stops(v)) + round, `${R}${BG}${k}:${v}`); }
    };
    const walk = (rules) => { for (const r of rules) { if (r.style) rule(r.style); if (r.cssRules && r.cssRules.length) walk(r.cssRules); } };
    for (const sh of document.styleSheets) try { walk(sh.cssRules); } catch (e) { /* another site's sheet */ }
    return out;
  }
  S.fromSheets = fromSheets;
  function strokes() {
    const out = [], cell = (clip, look, text) => { const i = out.length; out.push(`<div style="position:absolute;width:52px;height:13px;left:${20 + (i % 30) * 60}px;top:${12 + Math.floor(i / 30) * 24}px;${clip}"><div style="position:absolute;inset:0;transform-origin:0 0;${look}">${text || ''}</div></div>`); };
    for (const o of ['', ';opacity:.6']) for (const c of CLIP) for (const f of SHAPE) for (const q of PAINT) cell(c, `background:${q};${f}${o}`);
    for (const e of EDGE) { for (const f of SHAPE) cell('', `${e};${f}`); cell(CLIP[2], `${e};${SHAPE[2]}`); cell(CLIP[2], `${e};${SHAPE[3]}`); }
    for (const t of TYPE) for (const f of [0, 1, 6]) cell('', `font:700 13px serif;color:#fff;${t};${SHAPE[f]}`, 'Rift 7');
    const d = document.createElement('div'); d.setAttribute('aria-hidden', 'true'); d.id = 'cr-warm-strokes';
    // above the veil, as what is covered is not always painted; far too faint to see
    d.style.cssText = 'position:fixed;left:0;top:0;width:1840px;height:1140px;zoom:' + Math.min(1, innerWidth / 1840, innerHeight / 1140).toFixed(3) + ';pointer-events:none;z-index:2147483000;opacity:.008;will-change:opacity;overflow:hidden;contain:strict';
    d.innerHTML = out.join('');
    // and let one bar of each paint run through its corners, a fraction of a pixel at a time
    const bars = []; for (const c of [CLIP[1], CLIP[2]]) for (const o of ['', 'opacity:.92']) for (const q of PAINT) for (const e of ['', 'box-shadow:0 0 8px #fc6'])
      bars.push(`<div style="position:absolute;width:52px;height:9px;left:${20 + (bars.length % 30) * 60}px;top:${640 + Math.floor(bars.length / 30) * 20}px;${c}"><i style="position:absolute;inset:0;transform-origin:0 0;background:${q};${e};${o}"></i></div>`);
    const own = fromSheets().map((c, i) => `<div style="position:absolute;box-sizing:border-box;width:52px;height:20px;font:700 12px serif;left:${20 + (i % 30) * 60}px;top:${760 + Math.floor(i / 30) * 26}px;${c}">Ab<b style="position:absolute;inset:0;background:linear-gradient(90deg,#a63,#fe80)"></b></div>`);
    d.insertAdjacentHTML('beforeend', bars.join('') + own.join(''));
    const run = [...d.querySelectorAll('i')], at = [.9995, .994, .985, .96, .7123, .05, .02, .006]; let k = 0;
    // loot labels and damage numbers follow the camera, never on a whole pixel
    const pills = ['cr-lpill', 'cr-lpill hi', 'dmg-pop', 'dmg-pop crit'].flatMap((c) => ['#c8ccd6', '#4b9eff'].map((lc, i) => { const e = document.createElement('div'); e.className = c; e.style.cssText = `position:absolute;left:0;top:0;--lc:${lc};color:${lc}`;
      e.innerHTML = /pill/.test(c) ? '<span class="cri cri-ring"><img src="assets/icons/skill_ranger_4.webp" alt=""></span><span class="lp-rar">Rare</span><span class="lp-name">Tidebound Ring</span>' : '<small>Critical</small>1284'; d.appendChild(e); return e; }));
    const drift = (n) => pills.forEach((e, i) => { e.style.transform = `translate(${(200 + i * 190 + n * 1.37).toFixed(2)}px,${(1100 - n * .73).toFixed(2)}px) translate(-50%,-100%) scale(${i & 1 ? 1 : 1 + n * .013})`; if (i > 3) e.style.opacity = 1 - n * .1; });
    drift(0);
    const tick = setInterval(() => { drift(k); const x = at[k++]; if (x === undefined || !d.isConnected) { clearInterval(tick); return; } run.forEach((b, i) => { if (i & 2) b.style.width = x * 100 + '%'; else b.style.transform = `scaleX(${x})`; }); }, 90);
    // Things that move on their own (a pulsing prompt, a damage number) are separate layers, and laying them over the
    // page is another set of strokes. These must sit straight on the page, so each is faint by itself.
    const l = document.createElement('div'), lay = []; l.setAttribute('aria-hidden', 'true'); l.id = 'cr-warm-layers';
    l.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483000';
    const MOVE = ['transform:none', 'transform:translate(.37px,.41px)', 'transform:scale(1.03)', 'transform:scaleX(.985)', 'transform:rotate(9deg)', 'transform:perspective(200px) rotateY(20deg)'];
    for (const c of CLIP) for (const f of MOVE) for (const o of ['', 'opacity:.6;', 'filter:brightness(1.2);', 'filter:drop-shadow(0 0 3px #fc60);', 'mix-blend-mode:screen;'])
      for (const q of ['background:#fc600002', 'background:linear-gradient(90deg,#fc600000,#fc600003);border-radius:4px;box-shadow:0 0 8px #fc600003', 'background:linear-gradient(90deg,#a63,#fe8);opacity:.01', 'background:#c84;opacity:.01']) {
        const i = lay.length; lay.push(`<div style="position:absolute;width:40px;height:12px;left:${10 + (i % 24) * 50}px;top:${10 + Math.floor(i / 24) * 22}px;${c}"><div style="position:absolute;inset:0;transform-origin:0 0;will-change:transform,opacity;${f};${o}${q}"></div></div>`);
      }
    l.innerHTML = lay.join(''); document.body.append(d, l); setTimeout(() => { d.remove(); l.remove(); }, 1600);
  }
  let warmed = false;
  function warmPage() {
    if (warmed || !document.body.classList.contains('cr-veiled')) return; warmed = true;
    const d = document.createElement('div'); d.id = 'cr-warm'; d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:1;opacity:.02;overflow:hidden;contain:strict';
    d.innerHTML = LOOKS.map((c, i) => `<div style="position:absolute;left:${(i % 6) * 16}vw;top:${Math.floor(i / 6) * 30}vh;width:15vw;height:20vh;font:700 22px serif;color:#fff;${c}">Rift</div><div style="position:absolute;will-change:transform;left:${(i % 6) * 16 + 4}vw;top:${Math.floor(i / 6) * 30 + 8}vh;width:9vw;height:12vh;font:500 15px sans-serif;color:#fff;transform:scale(${1 + i * .07});${c}">Signal</div>`).join('');
    document.body.appendChild(d); gone(d, 900);
    try { strokes(); } catch (e) { /* only a warm-up */ }
  }
  // The same for the fight's own panels. The beach shows them one by one: the ultimate lighting up over a
  // full bar, a skill key pressed, the boss panel, a gold banner, loot. Each was a 50-200 ms stop, the first
  // time, in the middle of a fight. Paint copies of the real ones in those states while the veil is still up.
  let warmedHud = false;
  const tag = (ic, name, img) => `<span class="pt"><span class="cri cri-${ic}"><img src="assets/icons/${img}.webp" alt="" decoding="async"></span> ${name}<i><b style="width:70%"></b></i></span>`;
  S.warmHud = function (ms) {
    if (warmedHud || document.body.classList.contains('touch-ui')) return; warmedHud = true;
    const box = document.createElement('div'); box.id = 'cr-warm-hud'; box.setAttribute('aria-hidden', 'true'); box.inert = true;
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483000;opacity:.006;will-change:opacity;pointer-events:none;overflow:hidden;contain:strict';
    const copy = (id, fix) => {
      const src = document.getElementById(id); if (!src) return null;
      const el = src.cloneNode(true); el.style.cssText += ';display:flex!important;visibility:visible!important;opacity:1!important;transition:none!important';
      if (fix) fix(el); box.appendChild(el); return el;
    };
    copy('hud-bottom', (el) => {
      el.querySelectorAll('.skill-slot').forEach((s, i) => { s.style.setProperty('display', 'flex', 'important'); s.classList.remove('cr-locked'); if (i < 2) s.classList.add('triggered'); });
      const u = el.querySelector('#slot-5'); if (u) u.classList.add('ult-ready');
      const q = el.querySelector('#slot-parry'); if (q) q.classList.add('parry-now');
      // bars that are still empty have never been drawn at all: fill them, and let them move
      el.querySelectorAll('.ui-thin > i, .ui-bar .fill').forEach((f) => { f.style.width = '40%'; f.style.transform = 'none'; });
      const y = el.querySelector('.ui-thin.syn'); if (y) y.classList.add('full');
      // the Fortune bar when Frenzy starts: it pulses and its label turns orange (170-220 ms in the middle of a fight)
      const fo = el.querySelector('.ui-thin.fortune'), fv = el.querySelector('.fortl .v'); if (fo) setTimeout(() => { fo.classList.add('hot'); if (fv) fv.innerHTML = '<span class="frz">FRENZY 2× XP 20s</span>'; }, 420);
    });
    copy('boss-hud', (el) => {
      el.classList.add('visible'); el.style.cssText += ';position:absolute;right:20px;top:120px;width:420px';
      // An empty name and flat health count do not exercise the live
      // two-weight row. Keep the sample in the viewport at Cove width.
      el.style.setProperty('width', 'min(420px, 50vw)', 'important');
      const name = el.querySelector('#boss-name-label'), count = el.querySelector('#boss-hp-label');
      if (name) name.textContent = 'Ignaroth';
      if (count) count.innerHTML = '<b>84%</b> · 3780 / 4500';
      const row = el.querySelector('.boss-name-row');
      if (row) row.style.willChange = 'transform';
      const cast = el.querySelector('#boss-cast'); if (cast) cast.style.cssText += ';display:block!important;opacity:1!important';
      const hp = el.querySelector('#boss-hp-fill'); if (hp) { hp.style.width = '80%'; hp.style.transform = 'scaleX(.8)'; }
      const tr = el.querySelector('.boss-hp-track');
      if (tr && !tr.querySelector('#boss-hp-trail')) { const t = document.createElement('div'); t.id = 'boss-hp-trail'; tr.prepend(t); }
      const g = el.querySelector('#cr-giant') || el.appendChild(document.createElement('div'));
      g.id = 'cr-giant'; g.className = 'on'; g.style.cssText = 'display:grid;font:700 10.5px/1 Inter,sans-serif;color:#f5f2eb';
      g.innerHTML = tag('wing', 'Left wing', 'skill_ranger_4') + tag('fire', 'Horns', 'skill_berserker_2') + '<span class="pt br" style="opacity:.55;text-decoration:line-through">Tail</span>'
        + '<span class="pt"><svg class="cri cri-skull" viewBox="0 0 24 24"><use href="#cri-skull"></use></svg> Tail</span>'
        + '<span class="tp lock" style="opacity:.55">Topple<i style="display:block;width:70px;height:5px;border-radius:3px;overflow:hidden;background:#fff3"><b style="display:block;height:100%;width:40%;background:linear-gradient(90deg,#ffb02e,#fff0b0)"></b></i></span>';
    });
    copy('cr-op-banner', (el) => { el.className = 'on gold pop'; el.style.display = 'block'; const t = el.querySelector('.t'); if (t) t.textContent = 'TAKE MY LIGHT'; const b = el.querySelector('.bar i'); if (b) b.style.transform = 'scaleX(.4)'; });
    copy('style-rank', (el) => el.classList.add('on'));
    // The super prompt is display:block in the fight. The generic flex
    // clone lays out its text and its moving key hint differently.
    copy('cr-story-super', (el) => {
      el.classList.add('on');
      el.style.setProperty('display', 'block', 'important');
      el.style.top = '30%'; el.style.bottom = 'auto';
    });
    const more = document.createElement('div'); more.style.cssText = 'position:absolute;left:4%;top:40%;width:30%;font:700 13px Inter,sans-serif;color:#f6ead0';
    more.innerHTML = '<div style="padding:9px 14px;border-radius:9px;text-shadow:0 1px 4px #000;background:linear-gradient(rgba(46,35,16,.96),rgba(16,12,6,.98));box-shadow:0 0 23px rgba(255,209,110,.46),inset 0 0 0 2px rgba(9,11,17,.88)">Unleash</div>'
      + '<div style="margin:8px;padding:4px 9px;border-radius:6px;background:#0b101be0;border:1px solid #4b9eff;box-shadow:0 3px 10px rgba(0,0,0,.78),0 0 12px -2px #4b9eff;text-shadow:0 1px 2px #000">Relic</div>'
      + '<div style="margin:8px;transform:translateX(9px) scale(1.04);opacity:.8;background:linear-gradient(90deg,transparent,rgba(11,16,27,.85) 25%,rgba(8,14,24,.93));text-shadow:0 1px 2px #000,0 0 6px #0008">+4 gold</div>'
      + '<div style="width:90px;height:4px;filter:brightness(1.3);background:linear-gradient(90deg,#af753a,#ffe4a3);box-shadow:0 0 6px rgba(120,230,255,.8)"></div>'
      + '<div style="width:44px;height:44px;margin:8px;border-radius:50%;transform:scale(.9);background:#123;box-shadow:0 0 0 1.5px #bdf3ff,0 0 24px rgba(127,216,255,.55)"></div>';
    // A bar that slides is drawn by another road than one that stands still, and the first slide of the session costs
    // 100 ms wherever it happens. So let one of each kind slide, fade and pulse here.
    const run = document.createElement('div'); run.style.cssText = 'position:absolute;left:4%;top:8%;width:300px';
    const G3 = 'linear-gradient(90deg,#b8862b,#ffd56b,#fff1c2)', S8 = 'box-shadow:0 0 8px rgba(255,213,107,.7);';
    run.innerHTML = [['width', '5%', '60%', S8 + 'background:' + G3], ['width', '5%', '60%', 'background:linear-gradient(90deg,#af753a,#ffe4a3)'], ['width', '5%', '60%', 'background:#e8476c'],
      ['transform', 'scaleX(.1)', 'scaleX(.8)', 'transform-origin:0 50%;' + S8 + 'background:' + G3], ['opacity', '.2', '.9', 'background:' + G3], ['filter', 'brightness(1)', 'brightness(1.5)', S8 + 'background:' + G3],
      ['background-color', '#b8862b', '#fff1c2', ''], ['box-shadow', '0 0 2px #ffd56b', '0 0 22px #ffd56b', 'background:#123;'], ['height', '10%', '100%', 'background:' + G3]]
      .map(([k, a, b, c]) => `<div style="height:5px;margin:7px;border-radius:3px;overflow:hidden;background:rgba(255,213,107,.12)"><i data-b="${b}" data-k="${k}" style="display:block;height:100%;transition:${k} .25s;${c};${k}:${a}"></i></div>`).join('');
    // the first loot card: a turning dashed ring, a sheen sliding over it
    const drop = document.createElement('div'); drop.id = 'cr-drop'; drop.style.setProperty('--rc', '#4b9eff');
    drop.innerHTML = '<div class="ic"><div class="halo"></div><img src="assets/icons/skill_ranger_4.webp" alt=""></div><div><div class="k">RARE DROP</div><div class="n">Relic</div><div class="m">Weapon <b>12</b></div><div class="h">In your bag</div></div>';
    box.appendChild(drop);
    box.appendChild(run); box.appendChild(more);
    document.body.appendChild(box);
    const own = [...box.querySelectorAll('.ui-thin > i, .ui-bar .fill, #boss-hp-fill, #boss-hp-trail, #boss-posture-fill, .bc-fill, #boss-cast i, #cr-op-banner .bar i, #style-rank .gauge i')];
    const slide = (back) => {
      const k = back ? .7123 : .3547;      // part of a pixel wide, as in a fight: a soft edge is drawn its own way too
      own.forEach((f) => { if (/^boss-hp-/.test(f.id) || f.closest('.mp,.syn,.ui-bar,.bar,.gauge')) f.style.transform = `scaleX(${k})`; else f.style.width = k * 100 + '%'; });
      run.querySelectorAll('i').forEach((i) => { const a = i.dataset.a || (i.dataset.a = i.style.getPropertyValue(i.dataset.k)); i.style.setProperty(i.dataset.k, back ? a : i.dataset.b); });
    };
    setTimeout(() => slide(false), 120); setTimeout(() => { slide(true); drop.classList.add('out'); }, 640); gone(box, ms || 1300);
  };
  // The bag, the constellations, the daily cache and the loot sack: each was a stop the first time it opened. Draw them
  // once with this hero's own gear, over the veil and far too faint to see. They are copies: no window counts as open.
  let warmedPanels = false;
  S.warmPanels = function (g, ms) {
    if (warmedPanels || !g || !g.mmoState || !g.player || document.body.classList.contains('touch-ui')) return; warmedPanels = true;
    const box = document.createElement('div'); box.id = 'cr-warm-panels'; box.setAttribute('aria-hidden', 'true'); box.inert = true;
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483000;opacity:.008;will-change:opacity;pointer-events:none;overflow:hidden;contain:strict';
    const copy = (id, make, fix) => {
      try {
        if (make) make(); const src = document.getElementById(id); if (!src) return;
        const el = src.cloneNode(true); el.classList.remove('active', 'on', 'ui-closing'); el.style.cssText += ';display:flex!important;animation:none!important';
        if (fix) fix(el); box.appendChild(el);
      } catch (e) { console.warn('[smooth] ' + id, e); }
    };
    copy('inventory-modal', () => g.renderInventoryModal());
    copy('cr-sack-modal', () => { if (g.sackUi) { g.sackUi(); g.renderSack(); } });
    copy('cr-daily', () => { if (g.dlyRender) g.dlyRender(); });
    copy('gacha-modal', () => { if (!g.lookOpen) return; const t = g._gcTab; g._gcTab = 'looks'; g.gcRender(true); g._gcTab = t; }, (el) => {
      const c = el.querySelector('.wl-c'); if (c) { c.classList.add('try'); c.insertAdjacentHTML('afterbegin', '<i>New</i>'); }
    });
    // every state a star can be in, whatever this hero has learned so far
    copy('talent-modal', () => { if (g.refreshTalentUI) { g.refreshTalentUI(); g.renderTalentStars(); } }, (el) => {
      el.querySelectorAll('.tal-branch').forEach((b, k) => {
        b.querySelectorAll('.tal-node').forEach((n, i) => { n.classList.toggle('owned', (i + k) % 3 === 0); n.classList.toggle('maxed', (i + k) % 6 === 0); n.classList.toggle('avail', (i + k) % 3 === 1); });
        b.querySelectorAll('.tal-edge').forEach((n, i) => { n.classList.toggle('lit', i % 3 === 0); n.classList.toggle('avail', i % 3 === 1); n.classList.toggle('draw', i === 0); });
        const nx = b.querySelector('.tal-next'); if (nx) { nx.hidden = false; nx.classList.toggle('low', k === 1); nx.querySelector('span').textContent = 'Hawk Eye'; }
        const s = b.querySelector('.tal-node'), u = document.createElement('div'); u.className = 'tal-burst'; u.innerHTML = '<i class="ring"></i><i class="ray" style="--a:40deg"></i>'; if (s && !k) s.appendChild(u);
      });
      const t = el.querySelector('.tal-tip'); if (t) { t.classList.add('show'); t.style.cssText = 'left:60%;top:200px'; t.innerHTML = '<h4><span>Hawk Eye</span></h4><div class="tt-sub">Passive</div><div>Crit rate <b>+2%</b>.</div><div class="tt-cta">Click to unlock</div>'; }
    });
    const worn = Object.values(g.mmoState.equip || {}).find(Boolean);
    if (worn && g.itemTooltipHtml) copy('mmo-item-tip', null, (el) => { el.style.cssText = 'display:block!important;left:40%;top:120px'; el.innerHTML = g.itemTooltipHtml(worn, true); });
    document.body.appendChild(box); gone(box, ms || 900);
  };
  // The quest list and the fight's tip card. A new hero is spared both until the first episode is over (mmo_calm.js),
  // so they used to be drawn for the first time in the open, on the way to the Fairy Ring: 120-160 ms each.
  // Take the copies away only once they have really been painted: on a busy graphics card the page goes without a new frame
  // for a second and more, and copies removed on the clock alone were never drawn.
  function gone(box, ms) { setTimeout(() => { let n = 10; const f = () => { if (--n > 0) requestAnimationFrame(f); else box.remove(); }; f(); setTimeout(() => box.remove(), 4000); }, ms); }
  let warmedStory = false;
  S.warmStory = function (g, ms) {
    if (warmedStory || document.body.classList.contains('touch-ui')) return; warmedStory = true;
    const box = document.createElement('div'); box.id = 'cr-warm-story'; box.setAttribute('aria-hidden', 'true'); box.inert = true;
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483000;opacity:.008;will-change:opacity;pointer-events:none;overflow:hidden;contain:strict';
    if (g.updateStoryTrackerUI) g.updateStoryTrackerUI();
    for (const id of ['story-tracker', 'combat-tip']) {
      const src = document.getElementById(id); if (!src) continue;
      const el = src.cloneNode(true); el.classList.add('on');
      el.style.cssText += ';display:block!important;visibility:visible!important;opacity:1!important;transition:none!important;animation:none!important';
      // A new hero's tracker can be empty here. Paint the scrolling,
      // full version too, as when the opening quest hands control back.
      if (id === 'story-tracker') {
        el.style.cssText += ';position:absolute;left:12px;top:24px;width:296px;max-height:208px!important;overflow-y:scroll!important';
        const body = el.querySelector('#story-tracker-body');
        if (body) {
          body.style.setProperty('display', 'block', 'important');
          body.insertAdjacentHTML('afterbegin', '<div class="story-obj-line">Reach the Fairy Ring</div><div class="cr-bounty"><div class="h">Bounties</div><div class="b"><span>Ember Slimes</span><span>6 / 6</span></div><button class="cr-rift-btn">Rift Surge</button></div><div class="cr-daily-trk"><div class="ready">Claim reward</div></div><div class="cr-weekly"><div class="h">Weekly</div><b>Meadow Watch</b></div><div style="height:110px"></div>');
        }
      }
      el.querySelectorAll('.cr-bounty,.cr-wk,.cr-daily-trk,.cr-set-trk,.cr-weekly').forEach((e) => { e.style.cssText += ';display:block!important'; });
      box.appendChild(el);
    }
    try {
      const k = g.dlyLook && g.dlyLook();
      if (k) { const el = g.dlyPromiseUi(k, '+120 gold · +3 potions'); el.classList.add('on'); el.style.cssText += ';transition:none!important'; box.appendChild(el); }
    } catch (e) { console.warn('[smooth] gift', e); }
    try { lateHud(box); } catch (e) { console.warn('[smooth] late hud', e); }
    document.body.appendChild(box); gone(box, ms || 700);
    setTimeout(() => box.querySelectorAll('.bar i').forEach((i) => { i.style.transform = 'scaleX(.7123)'; }), 180);
  };
  // What the calm first levels (mmo_calm.js) hold back, and the marks of the first hunt: the move list, the chest, the ring
  // round a skill key, the goal arrow, the sprint ring, the banner in red. They used to be drawn for the first time in the
  // open, the whole lot at once as the road to the Fairy Ring opens: 110-245 ms. Their own small motions are left running,
  // as a part that moves by itself is drawn its own way.
  function lateHud(box) {
    const show = (el, css) => { el.style.cssText += ';visibility:visible!important;opacity:1!important;transition:none!important;' + css; box.appendChild(el); return el; };
    const copy = (id, cls, css, fix) => {
      const src = document.getElementById(id); if (!src) return;
      const el = src.cloneNode(true); el.setAttribute('class', cls); if (fix) fix(el); show(el, css);
    };
    const make = (cls, html, css) => { const el = document.createElement('div'); el.className = cls; el.innerHTML = html; show(el, css); return el; };
    ['show', 'show low', 'show empty'].forEach((c, i) => copy('stamina-ring', c, `display:block!important;left:0;top:0;transform:translate(${300.4 + i * 60}px,300.3px)`, (el) => {
      const f = el.querySelector('.fill'); if (f && i) f.setAttribute('stroke-dasharray', `${(f.getAttribute('stroke-dasharray') || '85').split(/[ ,]+/)[0] * .4} 114`);
    }));
    copy('dir-moves', '', 'display:flex!important;left:25%;bottom:185px', el => {
      el.querySelectorAll('.mv').forEach(m => { m.className = 'mv'; });
    });
    copy('dir-moves', '', 'display:flex!important;left:30%;bottom:140px', (el) => el.querySelectorAll('.mv').forEach((m, i) => { m.className = 'mv' + ['', ' cd', ' fire', ' break-now'][i % 4]; }));
    ['on', 'on ready'].forEach((c, i) => copy('cr-chest', c, `display:inline-flex!important;left:${40 + i * 160}px;right:auto;top:420px`, (el) => { const b = el.querySelector('.bar i'); if (b) b.style.width = '40%'; }));
    // A saved hero can warp here without ever showing a beach banner.
    // Create the real HUD first, then animate only the inert copies.
    window.CR_OP_UI?.ensure?.();
    ['on danger pop', 'on gold done pop'].forEach((c, i) => copy('cr-op-banner', c, `display:block!important;top:${180 + i * 110}px`, (el) => {
      const t = el.querySelector('.t'), n = el.querySelector('.c'), b = el.querySelector('.bar i');
      if (t) t.textContent = i ? 'EPISODE II COMPLETE' : 'OLD MOSSBELLY';
      if (n) n.textContent = i ? 'The Fifth Entry · +450 XP' : 'Follow the living roots';
      if (b) b.style.transform = i ? 'scaleX(1)' : 'scaleX(.37)';
    }));
    copy('cr-op-tip', 'on', 'display:block!important', (el) => { el.textContent = 'Hold to attack'; });
    make('cr-coach on', '<div class="l">PRESS 2</div>', 'display:block!important;left:600.5px;top:500.5px;width:56px;height:56px');
    // the line of dialogue in each speaker's colours, sliding in and at rest, and the Signal's voice breaking up: its box was
    // drawn for the first time a few seconds after every arrival, 240-300 ms twice over
    copy('cr-op-talk', 'sp-lyra on speaking ep-caption', 'display:flex!important', el => {
      el.querySelector('.nm').textContent = 'Lyra';
      el.querySelector('.tx').textContent = 'Four names crossed out. Yours is the fifth.';
    });
    ['sp-sig', 'sp-sig', 'sp-lyra', 'sp-hero', 'sp-foe'].forEach((c, i) => copy('cr-op-talk', c + ' on speaking', `display:flex!important;left:${20 + (i % 2) * 480}px;right:auto;top:${90 + (i >> 1) * 130}px;bottom:auto;--dur:1s`, (el) => {
      el.querySelector('.pf').innerHTML = '<img src="assets/icons/portrait_lyra.webp" alt="" style="width:100%;height:100%;object-fit:cover;object-position:50% 18%;display:block;border-radius:50%">';
      el.querySelector('.nm').textContent = 'The Signal'; const t = el.querySelector('.tx'); t.textContent = 'You carried the hour this far.'; t.classList.toggle('typing', !i);
      if (i === 1) t.style.cssText = 'animation:none!important;opacity:.55;text-shadow:2px 0 rgba(190,120,255,.7),-2px 0 rgba(90,220,255,.5)';
    }));
    // the lines that say what fell: plain, glowing for the good ones, and leaving (100-170 ms as a boss dropped its first piece)
    make('', ['', ' hi', ' hi out', ' out'].map((c, i) => `<div class="lf${c}" style="--lc:${['#2ee68a', '#ff9a2e', '#b266ff', '#4b9eff'][i]}"><b>★ Tidebound Ring</b><small>Epic · equipped</small></div>`).join(''), 'display:flex!important').id = 'loot-feed';
    // the names over fallen loot, in the layer they really live in: plain and glowing, whole and part pixels
    const names = document.getElementById('cr-loot-labels');
    if (names) {
      const el = names.cloneNode(false); el.style.zIndex = 'auto';
      [['', '#c8ccd6', 'ring'], ['', '#2ee68a', 'gloves'], ['', '#4b9eff', 'boot'], [' hi', '#b266ff', 'ring'], [' hi', '#ff9a2e', 'gloves']].forEach(([c, lc, ic], i) => {
        const d = document.createElement('div'); d.className = 'cr-lpill' + c; d.style.cssText = `display:inline-flex;left:${240 + i * 170}px;top:${330 + (i & 1)}px;--lc:${lc}`;
        d.innerHTML = `<span class="lp-rar">${c ? '★ Epic' : 'Rare'}</span><span class="lp-name">· <span class="cri cri-${ic}"><img src="assets/icons/skill_ranger_4.webp" alt=""></span> Tidebound Ring${i & 1 ? 's' : ''}</span>`; el.appendChild(d);
      });
      show(el, 'display:block!important');
    }
    if (document.getElementById('cr-calm-css')) make('', '<div class="a"></div><div class="d">24 m</div>', 'display:block!important;left:700.4px;top:300.6px').id = 'cr-goal-arrow';
  }
  const orig = GP.renderFrame;
  GP.renderFrame = function () {
    hook(this); if (!warmed) warmPage();
    // one frame after the HUD copies, under the same veil (the beach's veil too, for a new hero)
    if (warmedHud && !warmedPanels && this.isInWorld && document.body.classList.contains('cr-veiled')) { try { S.warmPanels(this); } catch (e) { warmedPanels = true; } }
    // a returning player goes straight to a town or a fight: the same panels, under the same loading screen (the cove calls it itself)
    if (!warmedHud && warmed && this.isInWorld && !window.CR_FIRST_RUN && !this._cvPending && !(this.inCove && this.inCove()) && document.body.classList.contains('cr-veiled')) { try { S.warmHud(1300); } catch (e) { warmedHud = true; } }
    if (warmedPanels && !warmedStory && this.isInWorld && !this._cvPending && !(this.inCove && this.inCove()) && document.body.classList.contains('cr-veiled')) { try { S.warmStory(this); } catch (e) { warmedStory = true; console.warn('[smooth] story', e); } }
    if (S.stats) { S.stats.frame++; S.stats.spent = 0; S.stats.made = 0; }
    // The sky and the ground never wait: a short stop is better than a black world.
    if (this.skyDome) this.skyDome._lkAt = -1e9;
    if (this.groundMesh) { this.groundMesh._lkAt = -1e9; for (const c of this.groundMesh.children) c._lkAt = -1e9; }
    S.live = !!(this.isInWorld && !document.body.classList.contains('cr-veiled') && !document.body.classList.contains('cr-title-on'));
    try { return orig.apply(this, arguments); } finally { S.live = false; }
  };
})();
