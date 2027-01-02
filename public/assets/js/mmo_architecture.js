/* =============================================================================
 * Chrono-Rift — Stylized Modular Settlement Architecture (Phase 1 + Phase 2)
 *
 *  Unified, low-draw-call batched architecture for Ashenvale Bastion AND all 8
 *  zone outposts across the world, engineered specifically for low-end mobile
 *  & CrazyGames performance:
 *    • Ashenvale Bastion (Main Town): continuous buttressed crenellated stone
 *      walls, 4 slate-roofed corner watchtowers, twin-towered North & South
 *      vaulted gatehouses with raised portcullises & banners, stepped-low south
 *      parapet, Blacksmith Forge Lodge + glowing hearth, Cleric Chapel + crystal
 *      fountain + herb beds, market stalls, noticeboard, portal dais, lanterns.
 *    • All 8 Biome-Themed Fortified Outposts (lazy-built on demand within 180m):
 *        1. meadows     — Timber Frontier Palisade (warm oak logs, cedar roofs)
 *        2. whisperwood — Mossy Ranger Palisade (moss-tinted logs, forest lanterns)
 *        3. catacombs   — Gothic Wardens' Stronghold (dark stone + iron spear fence,
 *                         arched crypt gatehouse, gothic bell-towers, teal flames)
 *        4. badlands    — Sun-Baked Sandstone Bulwark (terracotta ramparts, desert
 *                         shade canopies, spiked barricades, crimson banners)
 *        5. frostpeak   — Nordic Snow-Capped Keep (snow-draped granite walls,
 *                         steep snow-roofed longhouse & watchtowers, warm hearths)
 *        6. breach      — Aether Citadel Bastion (armored obsidian bulkheads,
 *                         glowing cyan energy conduits, arched energy gates, pylons)
 *        7. infernal    — Obsidian War Bastion (charred basalt walls, molten magma
 *                         seams, iron war-spikes, flaming iron watch-spires)
 *        8. citadel     — Chrono Sanctuary Bastion (ivory-obsidian walls with
 *                         burnished gold trim, temporal rune channels, obelisks)
 *
 *  Low-End & Mobile Optimizations:
 *    • Zero external building/wall GLB downloads; 10 shared procedural canvas
 *      textures (128x128 on touch/low-FX, 256x256 on desktop; <1.4 MB VRAM).
 *    • Biome palettes achieved via baked vertex-color tinting on shared materials
 *      (zero extra textures or shader recompiles when changing zones).
 *    • Static geometry merged per material (~8–13 draw calls per settlement).
 *    • Lazy 180m streaming: far outposts allocate 0 GPU buffers until approached.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.THREE) return;
  const GP = ChronoRiftCoOpGame.prototype;
  const T = window.THREE;

  const isTouch = () =>
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    (document.body && document.body.classList.contains('touch-ui'));

  function isLowTier(game) {
    return isTouch() || (game && game.gfxQuality === 'low') ||
      new URLSearchParams(location.search).get('fx') === 'low';
  }

  function makeRng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------------------------------------------------------------------------
  // 1. Shared Stylized Hand-Painted Procedural Texture & Material Palette
  // ---------------------------------------------------------------------------
  function mkCanvasTex(size, drawFn, opts) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    drawFn(ctx, size);
    const tex = new T.CanvasTexture(c);
    tex.wrapS = opts && opts.clampS ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    tex.wrapT = opts && opts.clampT ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    tex.encoding = T.sRGBEncoding || T.LinearEncoding;
    tex.anisotropy = opts && opts.aniso ? opts.aniso : 2;
    tex.needsUpdate = true;
    return tex;
  }

  function buildSharedMaterials(game) {
    if (game._archMats) return game._archMats;
    const low = isLowTier(game);
    const sz = low ? 128 : 256;
    const aniso = low ? 1 : 4;
    const rng = makeRng(0xA54E01);

    // 1) Warm weathered ashlar stone blocks (neutral-warm base so vertex colors can tint Sandstone / Marble / Granite!)
    const stoneTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#5a5248';
      ctx.fillRect(0, 0, S, S);
      const rows = 8, rh = S / rows;
      for (let r = 0; r < rows; r++) {
        const cols = 4, off = (r % 2) * (S / (cols * 2));
        for (let c = -1; c <= cols; c++) {
          const bw = S / cols;
          const x = c * bw + off + 1.5, y = r * rh + 1.5, w = bw - 3, h = rh - 3;
          const v = 166 + Math.floor((rng() - 0.5) * 30);
          const warm = Math.floor((rng() - 0.3) * 12);
          ctx.fillStyle = `rgb(${Math.min(248, v + warm)},${Math.min(244, v + Math.floor(warm * 0.5) - 3)},${Math.max(70, v - 12)})`;
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = 'rgba(255,250,236,0.20)';
          ctx.fillRect(x, y, w, Math.max(1.5, rh * 0.14));
          ctx.fillStyle = 'rgba(24,20,16,0.22)';
          ctx.fillRect(x, y + h - Math.max(1.5, rh * 0.14), w, Math.max(1.5, rh * 0.14));
          if (rng() < 0.22) {
            ctx.fillStyle = 'rgba(72,96,52,0.16)';
            ctx.fillRect(x + rng() * w * 0.5, y + h * 0.55, w * 0.35, h * 0.30);
          }
        }
      }
    }, { aniso });

    // 2) Darker dressed plinth / obsidian / buttress stone
    const stoneDarkTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#3b3733';
      ctx.fillRect(0, 0, S, S);
      const rows = 6, rh = S / rows;
      for (let r = 0; r < rows; r++) {
        const cols = 3, off = (r % 2) * (S / (cols * 2));
        for (let c = -1; c <= cols; c++) {
          const bw = S / cols;
          const x = c * bw + off + 1.5, y = r * rh + 1.5, w = bw - 3, h = rh - 3;
          const v = 114 + Math.floor((rng() - 0.5) * 26);
          ctx.fillStyle = `rgb(${v + 4},${v},${v - 6})`;
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = 'rgba(240,235,220,0.14)';
          ctx.fillRect(x, y, w, Math.max(1.5, rh * 0.12));
          ctx.fillStyle = 'rgba(14,12,10,0.28)';
          ctx.fillRect(x, y + h - Math.max(1.5, rh * 0.14), w, Math.max(1.5, rh * 0.14));
        }
      }
    }, { aniso });

    // 3) Cool slate-blue scalloped roof shingles
    const slateTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#253142';
      ctx.fillRect(0, 0, S, S);
      const rows = 8, cols = 6, rh = S / rows, cw = S / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + off + 1, y = r * rh + 1;
          const tone = (rng() - 0.5) * 24;
          ctx.fillStyle = `rgb(${Math.round(74 + tone)},${Math.round(96 + tone)},${Math.round(126 + tone * 1.1)})`;
          ctx.fillRect(x, y, cw - 2, rh - 2);
          ctx.fillStyle = 'rgba(185,215,245,0.17)';
          ctx.fillRect(x, y, cw - 2, Math.max(1.5, rh * 0.16));
          ctx.fillStyle = 'rgba(12,18,28,0.34)';
          ctx.fillRect(x, y + rh - Math.max(2, rh * 0.2), cw - 2, Math.max(2, rh * 0.2));
        }
      }
    }, { aniso });

    // 4) Warm cedar shingles
    const shingleWarmTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#342215';
      ctx.fillRect(0, 0, S, S);
      const rows = 8, cols = 6, rh = S / rows, cw = S / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + off + 1, y = r * rh + 1;
          const tone = (rng() - 0.5) * 22;
          ctx.fillStyle = `rgb(${Math.round(122 + tone)},${Math.round(82 + tone * 0.8)},${Math.round(54 + tone * 0.6)})`;
          ctx.fillRect(x, y, cw - 2, rh - 2);
          ctx.fillStyle = 'rgba(255,220,175,0.15)';
          ctx.fillRect(x, y, cw - 2, Math.max(1.5, rh * 0.14));
          ctx.fillStyle = 'rgba(20,12,6,0.35)';
          ctx.fillRect(x, y + rh - Math.max(2, rh * 0.22), cw - 2, Math.max(2, rh * 0.22));
        }
      }
    }, { aniso });

    // 5) Medieval half-timbered cream plaster wall
    const plasterTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#ddd0b4';
      ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,250,235,0.12)' : 'rgba(130,104,74,0.10)';
        ctx.fillRect(rng() * S, rng() * S, S * (0.08 + rng() * 0.16), S * (0.06 + rng() * 0.12));
      }
      const b = Math.max(5, Math.round(S * 0.075));
      ctx.fillStyle = '#4e3320';
      ctx.fillRect(0, 0, S, b); ctx.fillRect(0, S - b, S, b);
      ctx.fillRect(0, 0, b, S); ctx.fillRect(S - b, 0, b, S);
      ctx.fillRect(0, Math.round(S * 0.48), S, Math.round(b * 0.82));
      ctx.fillRect(Math.round(S * 0.48), 0, Math.round(b * 0.82), S);
      ctx.strokeStyle = '#4e3320';
      ctx.lineWidth = Math.max(4, Math.round(S * 0.055));
      ctx.beginPath();
      ctx.moveTo(b, S - b); ctx.lineTo(S * 0.48, S * 0.5);
      ctx.moveTo(S - b, S - b); ctx.lineTo(S * 0.52, S * 0.5);
      ctx.stroke();
      ctx.fillStyle = 'rgba(42,26,14,0.18)';
      ctx.fillRect(b, b, S - b * 2, Math.max(2, b * 0.4));
      ctx.fillRect(b, Math.round(S * 0.48 + b * 0.82), S - b * 2, Math.max(2, b * 0.35));
    }, { aniso });

    // 6) Oak/pine timber & palisade log grain
    const timberTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#734d30';
      ctx.fillRect(0, 0, S, S);
      const planks = 6, pw = S / planks;
      for (let i = 0; i < planks; i++) {
        const tone = (rng() - 0.5) * 24;
        ctx.fillStyle = `rgb(${Math.round(116 + tone)},${Math.round(77 + tone * 0.7)},${Math.round(47 + tone * 0.5)})`;
        ctx.fillRect(i * pw + 1, 0, pw - 2, S);
        ctx.fillStyle = 'rgba(26,15,8,0.45)';
        ctx.fillRect(i * pw, 0, 1.5, S);
        for (let g = 0; g < 6; g++) {
          ctx.fillStyle = g % 2 ? 'rgba(255,220,175,0.09)' : 'rgba(30,18,10,0.14)';
          ctx.fillRect(i * pw + 2 + rng() * (pw - 5), rng() * S * 0.3, Math.max(1, pw * 0.14), S * (0.4 + rng() * 0.5));
        }
      }
    }, { aniso });

    // 7) Heavy dyed canvas: sun-faded, stitched in widths, stained at the hem
    const mkDyedCanvas = (hex, trim) => mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = hex; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 26; i++) {                                      // fading and stains, wrapped so the cloth still tiles
        const x = rng() * S, y = rng() * S, r = S * (0.08 + rng() * 0.2), up = i % 3 !== 0;
        for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
          const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          g.addColorStop(0, up ? 'rgba(214,190,150,0.13)' : 'rgba(24,16,10,0.20)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g; ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
        }
      }
      for (let q = 0; q < S; q += 2) {                                    // the weave
        ctx.fillStyle = `rgba(255,236,205,${0.025 + rng() * 0.05})`; ctx.fillRect(0, q, S, 1);
        ctx.fillStyle = `rgba(18,12,8,${0.03 + rng() * 0.07})`; ctx.fillRect(q, 0, 1, S);
      }
      for (let i = 0; i < 3; i++) {                                       // seams between the widths
        const x = (i + 0.5) * S / 3; ctx.fillStyle = 'rgba(16,10,6,0.42)'; ctx.fillRect(x, 0, Math.max(1, S * 0.008), S);
        ctx.fillStyle = 'rgba(236,214,172,0.34)'; for (let y = 0; y < S; y += S * 0.045) ctx.fillRect(x - S * 0.012, y, S * 0.008, S * 0.022);
      }
      ctx.fillStyle = trim; ctx.fillRect(0, S * 0.90, S, S * 0.045);
      ctx.fillStyle = 'rgba(20,14,9,0.26)'; ctx.fillRect(0, S * 0.95, S, S * 0.05);
    }, { aniso });
    const canvasNavyTex = mkDyedCanvas('#3a4660', '#a08a5c');
    const canvasCrimsonTex = mkDyedCanvas('#6b3a2c', '#b0925c');

    // 8) Warm glowing leaded window panes
    const windowTex = mkCanvasTex(sz, (ctx, S) => {
      const gr = ctx.createRadialGradient(S * 0.5, S * 0.45, S * 0.05, S * 0.5, S * 0.5, S * 0.65);
      gr.addColorStop(0, '#fff6d0'); gr.addColorStop(0.55, '#ffc25a'); gr.addColorStop(1, '#c96f1d');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, S, S);
      const f = Math.max(4, Math.round(S * 0.09));
      ctx.fillStyle = '#3d2718';
      ctx.fillRect(0, 0, S, f); ctx.fillRect(0, S - f, S, f);
      ctx.fillRect(0, 0, f, S); ctx.fillRect(S - f, 0, f, S);
      const m = Math.max(2, Math.round(S * 0.045));
      ctx.fillRect(S * 0.5 - m * 0.5, 0, m, S);
      ctx.fillRect(0, S * 0.5 - m * 0.5, S, m);
    }, { aniso, clampS: true, clampT: true });

    // 9) Heraldic Ashenvale Banner (neutral-bright navy/gold base so vertex tint can shift crimson/violet!)
    const bannerTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#243862';
      ctx.fillRect(0, 0, S, S);
      const pad = Math.round(S * 0.09);
      ctx.strokeStyle = '#e5b650';
      ctx.lineWidth = Math.max(3, Math.round(S * 0.05));
      ctx.strokeRect(pad, pad, S - pad * 2, S - pad * 2);
      ctx.fillStyle = '#f6ce6a';
      ctx.beginPath();
      const cx = S * 0.5, cy = S * 0.46;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? S * 0.22 : S * 0.09;
        const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    }, { aniso, clampS: true, clampT: true });

    // 10) Noticeboard parchment flyers texture
    const noticeTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#5c3d26'; ctx.fillRect(0, 0, S, S);
      [
        [0.10, 0.14, 0.24, 0.30, '#ead8b4'], [0.40, 0.12, 0.22, 0.28, '#f0e2c2'],
        [0.68, 0.18, 0.22, 0.32, '#e2cca0'], [0.14, 0.54, 0.26, 0.30, '#efe0be'],
        [0.48, 0.50, 0.28, 0.32, '#e8d4ad']
      ].forEach(([nx, ny, nw, nh, col]) => {
        ctx.fillStyle = col; ctx.fillRect(nx * S, ny * S, nw * S, nh * S);
        ctx.fillStyle = '#59422b';
        for (let l = 0; l < 4; l++) ctx.fillRect((nx + 0.03) * S, (ny + 0.07 + l * 0.05) * S, (nw - 0.06) * S, Math.max(1.5, S * 0.015));
        ctx.fillStyle = '#b6342a'; ctx.fillRect((nx + nw * 0.45) * S, (ny + 0.02) * S, Math.max(2, S * 0.03), Math.max(2, S * 0.03));
      });
    }, { aniso, clampS: true, clampT: true });

    // 11) Bioluminescent spotted indigo-violet fairy mushroom cap texture (for South Highway Fairy Ring)
    const fairyCapTex = mkCanvasTex(sz, (ctx, S) => {
      const gr = ctx.createLinearGradient(0, 0, 0, S);
      gr.addColorStop(0.0, '#3034a8');
      gr.addColorStop(0.55, '#5948db');
      gr.addColorStop(0.84, '#4e9af5');
      gr.addColorStop(1.0, '#6cf4ff');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 18; i++) {
        const sx = (0.08 + rng() * 0.84) * S, sy = (0.14 + rng() * 0.64) * S;
        const sr = (0.032 + rng() * 0.042) * S;
        const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
        sg.addColorStop(0, 'rgba(225,248,255,0.96)');
        sg.addColorStop(0.55, 'rgba(135,215,255,0.68)');
        sg.addColorStop(1, 'rgba(85,115,240,0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
      }
    }, { aniso });

    // The Meadow ring has ribbed, luminous undersides, with a darker matte crown.
    const ringCapTex = mkCanvasTex(256, (ctx, S) => {
      const rand = makeRng(7294), gradient = ctx.createLinearGradient(0,0,0,S);
      ['#243543','#365e65','#51847e','#8dcab4','#bce3c3','#558f83','#1d4645']
        .forEach((c,i) => gradient.addColorStop(i/6,c));
      ctx.fillStyle = gradient; ctx.fillRect(0,0,S,S);
      for (let x=0; x<S; x+=3) {
        ctx.fillStyle = 'rgba(14,38,36,.35)';
        ctx.fillRect(x, S*(.50 + rand()*.13), 1, S*.5);
      }
      for (let i=0; i<740; i++) {
        ctx.fillStyle = i%2 ? 'rgba(215,243,192,.32)' : 'rgba(14,25,33,.22)';
        ctx.beginPath(); ctx.arc(rand()*S,rand()*S*.56,.4+rand()**5*2.2,0,Math.PI*2);ctx.fill();
      }
    }, { aniso });

    const mkMat = (opts) => {
      const m = new T.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.86, metalness: 0.05 }, opts));
      if (game && game.patchOccluderMaterial) game.patchOccluderMaterial(m);
      return m;
    };

    const mats = {
      stone: mkMat({ map: stoneTex, roughness: 0.88 }),
      stoneDark: mkMat({ map: stoneDarkTex, roughness: 0.90 }),
      slate: mkMat({ map: slateTex, roughness: 0.72, metalness: 0.12 }),
      shingleWarm: mkMat({ map: shingleWarmTex, roughness: 0.84 }),
      plaster: mkMat({ map: plasterTex, roughness: 0.88 }),
      timber: mkMat({ map: timberTex, roughness: 0.86 }),
      iron: mkMat({ color: 0x2c323e, roughness: 0.42, metalness: 0.65 }),
      gold: mkMat({ color: 0xe3b852, roughness: 0.34, metalness: 0.60 }),
      snow: mkMat({ color: 0xeaf3ff, roughness: 0.78, metalness: 0.04 }),
      canvasNavy: mkMat({ map: canvasNavyTex, roughness: 0.92, side: T.DoubleSide }),
      canvasCrimson: mkMat({ map: canvasCrimsonTex, roughness: 0.92, side: T.DoubleSide }),
      windowGlow: mkMat({ map: windowTex, emissive: 0xffa63a, emissiveMap: windowTex, emissiveIntensity: 1.18, roughness: 0.35 }),
      emberGlow: mkMat({ color: 0xff7b1c, emissive: 0xff5a10, emissiveIntensity: 1.55, roughness: 0.45 }),
      crystalGlow: mkMat({ color: 0x52f2de, emissive: 0x20ccb8, emissiveIntensity: 1.32, roughness: 0.22, metalness: 0.15 }),
      ringCap: mkMat({ map:ringCapTex, emissive:0x91ffcf, emissiveMap:ringCapTex, emissiveIntensity:.28, roughness:.68, metalness:0 }),
      fairyCap: mkMat({ map: fairyCapTex, emissive: 0x90a8ff, emissiveMap: fairyCapTex, emissiveIntensity: 0.82, roughness: 0.32, metalness: 0.06 }),
      fairyPool: mkMat({ color: 0x165e68, emissive: 0x124a58, emissiveIntensity: 0.44, roughness: 0.16, metalness: 0.12 }),
      banner: mkMat({ map: bannerTex, roughness: 0.85, side: T.DoubleSide }),
      notice: mkMat({ map: noticeTex, roughness: 0.90 }),
      foliage: mkMat({ color: 0x4b8f3e, roughness: 0.88 })
    };
    if (window.CR_MATTER) window.CR_MATTER.arch(mats);
    game._archMats = mats;
    return mats;
  }

  // ---------------------------------------------------------------------------
  // 2. Per-Material Static Geometry Batcher (Ultra-Low Draw Calls + Baked AO)
  // ---------------------------------------------------------------------------
  const _mat4 = new T.Matrix4();
  const _nmat = new T.Matrix3();
  const _posV = new T.Vector3();
  const _nrmV = new T.Vector3();
  const _quat = new T.Quaternion();
  const _eul = new T.Euler();
  const _scl = new T.Vector3();
  const _trn = new T.Vector3();

  function makeBoxWorldUV(w, h, d, uvScale) {
    const g = new T.BoxGeometry(w, h, d);
    const non = g.index ? g.toNonIndexed() : g;
    const pos = non.attributes.position, nrm = non.attributes.normal, uv = non.attributes.uv;
    const s = uvScale || 0.38;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
      if (ny > 0.7) uv.setXY(i, (x + w * 0.5) * s, (z + d * 0.5) * s);
      else if (nx > 0.7) uv.setXY(i, (z + d * 0.5) * s, (y + h * 0.5) * s);
      else uv.setXY(i, (x + w * 0.5) * s, (y + h * 0.5) * s);
    }
    uv.needsUpdate = true;
    if (g !== non) g.dispose();
    return non;
  }

  function makeGableRoofGeo(w, h, d, uvScale) {
    const hw = w * 0.5, hd = d * 0.5, slopeLen = Math.hypot(hw, h), s = uvScale || 0.42;
    const P = [], UV = [];
    const tri = (ax, ay, az, au, av, bx, by, bz, bu, bv, cx, cy, cz, cu, cv) => {
      P.push(ax, ay, az, bx, by, bz, cx, cy, cz); UV.push(au, av, bu, bv, cu, cv);
    };
    tri(-hw, 0, -hd, 0, 0,  -hw, 0, hd, d * s, 0,  0, h, hd, d * s, slopeLen * s);
    tri(-hw, 0, -hd, 0, 0,  0, h, hd, d * s, slopeLen * s,  0, h, -hd, 0, slopeLen * s);
    tri(hw, 0, hd, 0, 0,  hw, 0, -hd, d * s, 0,  0, h, -hd, d * s, slopeLen * s);
    tri(hw, 0, hd, 0, 0,  0, h, -hd, d * s, slopeLen * s,  0, h, hd, 0, slopeLen * s);
    tri(-hw, 0, -hd, 0, 0,  hw, 0, -hd, w * s, 0,  hw, 0, hd, w * s, d * s);
    tri(-hw, 0, -hd, 0, 0,  hw, 0, hd, w * s, d * s,  -hw, 0, hd, 0, d * s);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2));
    g.computeVertexNormals();
    return g;
  }

  function makeGableEndGeo(w, h, d, uvScale) {
    const hw = w * 0.5, hd = d * 0.5, s = uvScale || 0.36;
    const P = [-hw, 0, hd,  hw, 0, hd,  0, h, hd,  hw, 0, -hd,  -hw, 0, -hd,  0, h, -hd];
    const UV = [0, 0,  w * s, 0,  hw * s, h * s,  0, 0,  w * s, 0,  hw * s, h * s];
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2));
    g.computeVertexNormals();
    return g;
  }

  class GeoBatcher {
    constructor(mats, originX, originZ) {
      this.mats = mats; this.ox = originX || 0; this.oz = originZ || 0; this.buckets = {};
    }
    _bucket(key) {
      return this.buckets[key] || (this.buckets[key] = { p: [], n: [], u: [], c: [], e: [] });
    }
    pushGeo(matKey, geo, wx, wy, wz, ry = 0, rx = 0, rz = 0, tint = null, groundAO = true, box = null, round = 0) {
      const non = geo.index ? geo.toNonIndexed() : geo;
      if (window.CR_MATTER) window.CR_MATTER.uv(matKey, non, box, round, wx, wz);
      const pos = non.attributes.position, nrm = non.attributes.normal, uv = non.attributes.uv;
      _eul.set(rx, ry, rz, 'YXZ'); _quat.setFromEuler(_eul);
      _trn.set(wx - this.ox, wy, wz - this.oz); _scl.set(1, 1, 1);
      _mat4.compose(_trn, _quat, _scl); _nmat.getNormalMatrix(_mat4);
      const B = this._bucket(matKey), edge = non.attributes.aEdge;
      if (edge) { while (B.e.length < B.p.length / 3 * 4) B.e.push(0); for (let i = 0; i < edge.array.length; i++) B.e.push(edge.array[i]); }
      const tr = tint ? tint[0] : 1, tg = tint ? tint[1] : 1, tb = tint ? tint[2] : 1;
      for (let i = 0; i < pos.count; i++) {
        _posV.fromBufferAttribute(pos, i).applyMatrix4(_mat4);
        _nrmV.fromBufferAttribute(nrm, i).applyMatrix3(_nmat).normalize();
        B.p.push(_posV.x, _posV.y, _posV.z);
        B.n.push(_nrmV.x, _nrmV.y, _nrmV.z);
        B.u.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
        const ao = groundAO ? Math.min(1.0, 0.76 + Math.max(0, _posV.y) * 0.24) : 1.0;
        const sky = 0.95 + Math.max(0, _nrmV.y) * 0.08;
        B.c.push(tr * ao * sky, tg * ao * sky, tb * ao * sky);
      }
      if (non !== geo) non.dispose();
    }
    box(matKey, w, h, d, wx, wy, wz, ry = 0, rx = 0, rz = 0, uvScale = 0.36, tint = null, groundAO = true) {
      const g = makeBoxWorldUV(w, h, d, uvScale);
      this.pushGeo(matKey, g, wx, wy, wz, ry, rx, rz, tint, groundAO, [w, h, d]);
      g.dispose();
    }
    panel(matKey, w, h, d, wx, wy, wz, ry = 0, rx = 0, rz = 0, tint = null, groundAO = false) {
      const g = new T.BoxGeometry(w, h, d);
      this.pushGeo(matKey, g, wx, wy, wz, ry, rx, rz, tint, groundAO);
      g.dispose();
    }
    cyl(matKey, rTop, rBot, h, segs, wx, wy, wz, ry = 0, rx = 0, rz = 0, uvScale = 0.34, tint = null, groundAO = true) {
      const g = new T.CylinderGeometry(rTop, rBot, h, segs);
      const uv = g.attributes.uv;
      const su = Math.max(1, Math.round(Math.max(rTop, rBot) * Math.PI * 2 * uvScale));
      const sv = Math.max(1, h * uvScale);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
      this.pushGeo(matKey, g, wx, wy, wz, ry, rx, rz, tint, groundAO, null, 1);
      g.dispose();
    }
    cone(matKey, r, h, segs, wx, wy, wz, ry = 0, uvScale = 0.42, tint = null) {
      const g = new T.ConeGeometry(r, h, segs);
      const uv = g.attributes.uv;
      const su = Math.max(2, Math.round(r * Math.PI * 2 * uvScale));
      const sv = Math.max(1, h * uvScale);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
      this.pushGeo(matKey, g, wx, wy, wz, ry, 0, 0, tint, false, null, 1);
      g.dispose();
    }
    gableRoof(matKey, gableMatKey, w, h, d, overhang, wx, wy, wz, ry = 0, uvScale = 0.42, roofTint = null, gableTint = null) {
      const rg = makeGableRoofGeo(w + overhang * 2, h, d + overhang * 2, uvScale);
      this.pushGeo(matKey, rg, wx, wy, wz, ry, 0, 0, roofTint, false);
      rg.dispose();
      if (gableMatKey) {
        const eg = makeGableEndGeo(w, h - 0.04, d, 0.36);
        this.pushGeo(gableMatKey, eg, wx, wy, wz, ry, 0, 0, gableTint, false);
        eg.dispose();
      }
    }
    dome(matKey, r, sx, sy, sz, segs, wx, wy, wz, ry = 0, rx = 0, rz = 0, tint = null, groundAO = true) {
      const hSegs = Math.max(4, Math.floor((segs || 8) * 0.65));
      const g = new T.SphereGeometry(r, segs || 8, hSegs, 0, Math.PI * 2, 0, Math.PI * 0.56);
      g.scale(sx || 1, sy || 1, sz || 1);
      g.computeVertexNormals();
      this.pushGeo(matKey, g, wx, wy, wz, ry, rx, rz, tint, groundAO);
      g.dispose();
    }
    buildGroup(name) {
      const group = new T.Group();
      group.name = name || 'settlement_arch';
      group.position.set(this.ox, 0, this.oz);
      let drawCalls = 0, verts = 0;
      Object.keys(this.buckets).forEach((k) => {
        const B = this.buckets[k];
        if (!B.p.length || !this.mats[k]) return;
        // Bake damp footings, cool under-eaves and sun-bleaching once as the
        // Bastion and highway batches are assembled. No new materials or passes.
        const meadow = name === 'ashenvale_bastion_arch' || name === 'south_highway_near' || name === 'south_highway_lake';
        const outpost = name.startsWith('outpost_');
        // Apply footing wear to arenas and roadside landmarks too. Rotating gears
        // and windmill sails have no ground contact in their local space.
        if (!/gear|sails/.test(name) && ['stone','stoneDark','plaster','timber','shingleWarm','slate'].includes(k)) {
          // Keep the warm masonry distinct from blue-grey slate and red clay.
          // Outposts already use local stone, roof and timber tints. Keep those and
          // bake the same footing shadows and directional wear into their vertices.
          const [red,green,blue] = !meadow ? [1,1,1] : {
            stone:[1.04,1.07,1.13], stoneDark:[.77,.89,1.14], plaster:[1.08,1.01,.91],
            slate:[.52,.76,1.16], shingleWarm:[1.33,.85,.74], timber:[.91,.75,.70], ...(window.CR_MATTER ? window.CR_MATTER.TINT : null)
          }[k];
          for (let i=0; i<B.p.length; i+=3) {
            const h = Math.max(0,B.p[i+1]), ny = B.n[i+1];
            const damp = Math.max(0,1-h/1.45);
            const shade = 1 + Math.min(0,ny)*.23;
            const bleach = Math.max(0,ny)*Math.min(1,h*.13);
            B.c[i]   *= red * shade * (1 - damp*.26 + bleach*.13);
            B.c[i+1] *= green * shade * (1 - damp*.15 + bleach*.07);
            B.c[i+2] *= blue * shade * (1 - damp*.11 + bleach*.01);
          }
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(B.p, 3));
        geo.setAttribute('normal', new T.Float32BufferAttribute(B.n, 3));
        geo.setAttribute('uv', new T.Float32BufferAttribute(B.u, 2));
        geo.setAttribute('color', new T.Float32BufferAttribute(B.c, 3));
        if (B.e.length) { while (B.e.length < B.p.length / 3 * 4) B.e.push(0); geo.setAttribute('aEdge', new T.Float32BufferAttribute(B.e, 4)); }
        geo.computeBoundingSphere();
        const mesh = new T.Mesh(geo, this.mats[k]);
        // Key silhouettes only. Reuse the sun's bounded shadow map; skip
        // stained glass, signage, railings on distant chunks, and emissives.
        const landmark = !isLowTier(window.game) && (meadow || name==='windmill_sails_mesh' || name==='outpost_whisperwood');
        mesh.castShadow = landmark && ['stone','timber','shingleWarm','slate','plaster'].includes(k);
        mesh.receiveShadow = landmark && !this.mats[k].emissiveMap && !/glow|fairy|ringCap/i.test(k);
        mesh.frustumCulled = landmark || outpost;
        group.add(mesh);
        drawCalls++;
        verts += B.p.length / 3;
      });
      group.userData.archStats = { drawCalls, verts };
      return group;
    }
  }

  // ---------------------------------------------------------------------------
  // 2B. Single-Draw-Call Ground Light Pools & GPU Chimney Smoke / Fireflies
  // ---------------------------------------------------------------------------
  const POOL_V = `
    attribute vec3 aColor;
    attribute float aPhase;
    varying vec2 vUv; varying vec3 vCol; varying float vPhase;
    void main() {
      vUv = uv; vCol = aColor; vPhase = aPhase;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const POOL_F = `
    uniform float uTime; uniform float uNight;
    varying vec2 vUv; varying vec3 vCol; varying float vPhase;
    void main() {
      float d = length(vUv);
      if (d > 1.0) discard;
      float fall = pow(max(0.0, 1.0 - d), 2.1);
      float core = pow(max(0.0, 1.0 - d * 1.48), 2.5) * 0.42;
      float flick = 0.91 + 0.09 * sin(uTime * 4.4 + abs(vPhase) * 6.283) * sin(uTime * 7.1 + abs(vPhase) * 3.141);
      float boost = (vPhase < 0.0 ? mix(0.56, 0.94, uNight) : mix(0.22, 0.78, uNight)) * flick;
      float a = clamp((fall + core) * boost, 0.0, 0.88);
      gl_FragColor = vec4(vCol * (fall * 0.92 + core * 1.15) * boost, a);
    }`;

  // GPU-animated chimney smoke, dusk fireflies, fairy spores, forge anvil sparks & rising embers (1 draw call!)
  const ATMO_V = `
    uniform float uTime; uniform float uNight; uniform float uPSize;
    attribute vec4 aData; // x=phase, y=speed, z=radius/spread, w=kind (0=smoke, 1=firefly, 2=fairy spore, 3=anvil spark, 4=rising ember)
    attribute vec3 aColor;
    varying float vAlpha; varying vec3 vCol; varying float vKind;
    void main() {
      vCol = aColor; vKind = aData.w;
      vec3 p = position;
      float ph = aData.x, spd = aData.y, rad = aData.z;
      if (aData.w < 0.5) {
        // Rising curling chimney smoke puff
        float cyc = fract(uTime * spd + ph);
        p.y += cyc * 5.6;
        p.x += sin(cyc * 4.8 + ph * 6.283) * (0.22 + cyc * rad);
        p.z += cos(cyc * 3.9 + ph * 4.1) * (0.18 + cyc * rad * 0.8);
        vAlpha = sin(cyc * 3.14159) * (0.20 + 0.12 * uNight);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((14.0 + cyc * 26.0) * uPSize / max(1.0, -mv.z * 0.055), 3.0, 44.0);
        gl_Position = projectionMatrix * mv;
      } else if (aData.w < 1.5) {
        // Lazily drifting golden firefly (fades smoothly in at dusk & night)
        float t = uTime * spd + ph * 6.283;
        p.x += sin(t * 1.1) * rad;
        p.z += cos(t * 0.9 + ph * 3.0) * rad;
        p.y += sin(t * 1.7 + ph * 5.0) * 0.55;
        float twinkle = 0.45 + 0.55 * sin(uTime * 3.4 + ph * 19.0);
        vAlpha = smoothstep(0.12, 0.65, uNight) * twinkle * 0.92;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((9.5 + 4.5 * twinkle) * uPSize / max(1.0, -mv.z * 0.055), 2.5, 18.0);
        gl_Position = projectionMatrix * mv;
      } else if (aData.w < 2.5) {
        // Bioluminescent fairy ring spores (visible softly in daylight, vivid at dusk/night)
        float cyc = fract(uTime * (spd * 0.32) + ph);
        float ang = uTime * spd + ph * 6.283;
        p.x += sin(ang) * rad;
        p.z += cos(ang * 0.85 + ph * 4.0) * rad;
        p.y += cyc * 2.4 + sin(ang * 1.6) * 0.22;
        float twinkle = 0.55 + 0.45 * sin(uTime * 4.1 + ph * 23.0);
        vAlpha = sin(cyc * 3.14159) * (0.48 + 0.44 * uNight) * twinkle;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((10.5 + 5.5 * twinkle) * uPSize / max(1.0, -mv.z * 0.055), 3.0, 20.0);
        gl_Position = projectionMatrix * mv;
      } else if (aData.w < 3.5) {
        // Rhythmic parabolic forging anvil sparks (incandescent day & night)
        float cyc = fract(uTime * spd + ph);
        float ang = ph * 43.982297;
        float burst = smoothstep(0.0, 0.08, cyc) * (1.0 - smoothstep(0.52, 0.98, cyc));
        p.x += cos(ang) * cyc * rad;
        p.z += sin(ang) * cyc * rad;
        p.y += cyc * 1.55 - cyc * cyc * 1.68;
        vAlpha = burst * (0.76 + 0.24 * uNight);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((8.8 - cyc * 4.8) * uPSize / max(1.0, -mv.z * 0.055), 2.2, 14.0);
        gl_Position = projectionMatrix * mv;
      } else {
        // Rising warm hearth / campfire / brazier embers
        float cyc = fract(uTime * spd + ph);
        p.y += cyc * 2.85;
        p.x += sin(cyc * 5.2 + ph * 12.566) * rad;
        p.z += cos(cyc * 4.4 + ph * 9.424) * rad;
        float twinkle = 0.62 + 0.38 * sin(uTime * 6.8 + ph * 29.0);
        vAlpha = sin(cyc * 3.14159) * (0.58 + 0.38 * uNight) * twinkle;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((7.8 - cyc * 3.4) * uPSize / max(1.0, -mv.z * 0.055), 2.0, 13.0);
        gl_Position = projectionMatrix * mv;
      }
    }`;
  const ATMO_F = `
    varying float vAlpha; varying vec3 vCol; varying float vKind;
    void main() {
      vec2 uv = gl_PointCoord * 2.0 - 1.0;
      float d = length(uv);
      if (d > 1.0 || vAlpha < 0.01) discard;
      float soft = vKind < 0.5 ? pow(1.0 - d, 1.8) : (vKind > 2.5 ? pow(1.0 - d, 2.2) : pow(1.0 - d, 2.8));
      gl_FragColor = vec4(vCol, clamp(soft * vAlpha, 0.0, 0.94));
    }`;

  function getSharedAtmoUniforms(game) {
    if (!game._archAtmoU) {
      game._archAtmoU = {
        uTime: { value: 0 },
        uNight: { value: 0 },
        uPSize: { value: Math.min(2, window.devicePixelRatio || 1) }
      };
    }
    return game._archAtmoU;
  }

  // Project near-ground edges of the static Bastion into one local contact
  // mask. Blur once at construction, never in a screen-space pass.
  function bastionFootings(batch) {
    const mask=document.createElement('canvas'), blur=document.createElement('canvas');
    mask.width=mask.height=blur.width=blur.height=256;
    const ctx=mask.getContext('2d', { willReadFrequently: true }), out=blur.getContext('2d', { willReadFrequently: true });
    if (!ctx || !out || !('filter' in out)) return null;
    ctx.setTransform(4,0,0,4,128,128);
    ctx.lineWidth=.48;
    ctx.lineCap='round';
    ctx.beginPath();
    for (const key of ['stone','stoneDark','timber','plaster']) {
      const p=batch.buckets[key]?.p;
      if (!p) continue;
      for (let i=0;i<p.length;i+=9) {
        if (Math.min(p[i+1],p[i+4],p[i+7])>.2) continue;
        for (let j=0;j<9;j+=3) {
          const a=i+j,b=i+(j+3)%9;
          if (Math.abs(p[a+1])>.24 || Math.abs(p[b+1])>.24) continue;
          ctx.moveTo(p[a],p[a+2]);
          ctx.lineTo(p[b],p[b+2]);
        }
      }
    }
    ctx.stroke();
    out.filter='blur(5px)';
    out.globalAlpha=.53;
    out.drawImage(mask,0,0);
    out.filter='blur(1.3px)';
    out.globalAlpha=.68;
    out.drawImage(mask,0,0);
    const geo=new T.PlaneGeometry(64,64,20,20).rotateX(-Math.PI/2);
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({
      map:new T.CanvasTexture(blur),color:0x101923,transparent:true,opacity:.76,
      depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
    }));
    mesh.name='bastion_footings';
    mesh.position.y=.026;
    mesh.renderOrder=-2;
    return mesh;
  }

  function buildLightPoolMesh(game, ox, oz, pools) {
    if (!pools || !pools.length) return null;
    const U = getSharedAtmoUniforms(game);
    if (!game._archPoolMat) {
      const m = new T.ShaderMaterial({
        uniforms: U, vertexShader: POOL_V, fragmentShader: POOL_F,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide
      });
      m.userData.noTerrain = true;
      game._archPoolMat = m;
    }
    const P = [], UV = [], COL = [], PH = [];
    for (let i = 0; i < pools.length; i++) {
      const lp = pools[i];
      const lx = lp.x - ox, lz = lp.z - oz, r = lp.r || 4.8, y = lp.y || 0.075;
      const cr = lp.col[0], cg = lp.col[1], cb = lp.col[2], ph = lp.phase || (i * 0.37);
      const quad = [
        [lx - r, y, lz - r, -1, -1], [lx + r, y, lz - r, 1, -1], [lx + r, y, lz + r, 1, 1],
        [lx - r, y, lz - r, -1, -1], [lx + r, y, lz + r, 1, 1], [lx - r, y, lz + r, -1, 1]
      ];
      for (let q = 0; q < 6; q++) {
        P.push(quad[q][0], quad[q][1], quad[q][2]);
        UV.push(quad[q][3], quad[q][4]);
        COL.push(cr, cg, cb);
        PH.push(ph);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2));
    g.setAttribute('aColor', new T.Float32BufferAttribute(COL, 3));
    g.setAttribute('aPhase', new T.Float32BufferAttribute(PH, 1));
    const mesh = new T.Mesh(g, game._archPoolMat);
    mesh.renderOrder = 6;
    mesh.frustumCulled = false;
    return mesh;
  }

  function buildAtmoPoints(game, ox, oz, chimneys, fireflyZones, low, fairyZones, sparkZones) {
    const P = [], D = [], COL = [];
    const rng = makeRng(0xF1EEF1);
    const smokePerChimney = low ? 4 : 8;
    (chimneys || []).forEach(([cx, cy, cz]) => {
      for (let i = 0; i < smokePerChimney; i++) {
        P.push(cx - ox, cy, cz - oz);
        D.push(i / smokePerChimney, 0.14 + rng() * 0.05, 0.65 + rng() * 0.45, 0.0);
        COL.push(0.74, 0.78, 0.86);
      }
    });
    const flyCount = low ? 10 : 24;
    if (fireflyZones && fireflyZones.length) {
      for (let i = 0; i < flyCount; i++) {
        const z = fireflyZones[i % fireflyZones.length];
        const a = rng() * Math.PI * 2, rr = rng() * z[3];
        P.push(z[0] + Math.cos(a) * rr - ox, z[1] + rng() * 1.4, z[2] + Math.sin(a) * rr - oz);
        D.push(rng(), 0.55 + rng() * 0.55, 0.9 + rng() * 1.1, 1.0);
        COL.push(1.0, 0.86, 0.42);
      }
    }
    const fairyCount = low ? 12 : 26;
    if (fairyZones && fairyZones.length) {
      for (let i = 0; i < fairyCount; i++) {
        const z = fairyZones[i % fairyZones.length];
        const a = rng() * Math.PI * 2, rr = 0.6 + rng() * z[3];
        P.push(z[0] + Math.cos(a) * rr - ox, z[1] + rng() * 0.6, z[2] + Math.sin(a) * rr - oz);
        D.push(rng(), 0.48 + rng() * 0.42, 0.55 + rng() * 0.75, 2.0);
        if (z[4]) COL.push(z[4][0], z[4][1], z[4][2]);
        else if (i % 3 === 0) COL.push(0.68, 0.52, 1.0);
        else COL.push(0.32, 0.95, 1.0);
      }
    }
    if (sparkZones && sparkZones.length) {
      sparkZones.forEach((sz) => {
        const isAnvil = sz[4] === 'anvil';
        const cnt = isAnvil ? (low ? 8 : 16) : (low ? 6 : 12);
        const col = sz[5] || (isAnvil ? [1.0, 0.80, 0.30] : [1.0, 0.56, 0.18]);
        for (let i = 0; i < cnt; i++) {
          const jitter = isAnvil ? 0.16 : 0.34;
          P.push(
            sz[0] + (rng() - 0.5) * jitter - ox,
            sz[1] + (rng() - 0.5) * 0.12,
            sz[2] + (rng() - 0.5) * jitter - oz
          );
          if (isAnvil) {
            // Staggered rhythmic forge strike cadence
            const grpPhase = (Math.floor(i / 4) * 0.25) + rng() * 0.08;
            D.push(grpPhase, 0.72 + rng() * 0.28, (sz[3] || 1.15) * (0.55 + rng() * 0.65), 3.0);
            const hot = i % 3 === 0 ? 1.0 : 0.84;
            COL.push(col[0], Math.min(1, col[1] * (0.9 + hot * 0.18)), Math.min(1, col[2] * (0.7 + hot * 0.5)));
          } else {
            D.push(rng(), 0.26 + rng() * 0.18, (sz[3] || 0.48) * (0.65 + rng() * 0.55), 4.0);
            COL.push(col[0], col[1], col[2]);
          }
        }
      });
    }
    if (!P.length) return null;
    const U = getSharedAtmoUniforms(game);
    if (!game._archAtmoMat) {
      const m = new T.ShaderMaterial({
        uniforms: U, vertexShader: ATMO_V, fragmentShader: ATMO_F,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending
      });
      m.userData.noTerrain = true;
      game._archAtmoMat = m;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('aData', new T.Float32BufferAttribute(D, 4));
    g.setAttribute('aColor', new T.Float32BufferAttribute(COL, 3));
    const pts = new T.Points(g, game._archAtmoMat);
    pts.renderOrder = 12;
    pts.frustumCulled = false;
    return pts;
  }

  // ---------------------------------------------------------------------------
  // 3. Modular Architectural Component Helpers
  // ---------------------------------------------------------------------------
  function addStoneCurtainWall(B, obstacles, x1, z1, x2, z2, opts) {
    const o = opts || {};
    const h = o.height || 4.6, thick = o.thick || 1.7, low = !!o.low;
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    if (len < 0.8) return;
    const ang = Math.atan2(dx, dz), mx = (x1 + x2) * 0.5, mz = (z1 + z2) * 0.5;
    const nx = dz / len, nz = -dx / len, inSign = o.inwardSign || 1;
    const stT = o.stoneTint || null, dkT = o.darkTint || null;

    B.box('stoneDark', thick + 0.42, 0.78, len + 0.1, mx, 0.39, mz, ang, 0, 0, 0.35, dkT);
    B.box('stone', thick, h, len, mx, h * 0.5, mz, ang, 0, 0, 0.35, stT);
    B.box('stoneDark', thick + 0.34, 0.34, len + 0.12, mx, h + 0.14, mz, ang, 0, 0, 0.36, dkT);

    const mStep = low ? 2.25 : 1.85;
    const mCount = Math.max(2, Math.floor(len / mStep)), actualStep = len / mCount;
    for (let i = 0; i < mCount; i++) {
      const f = (i + 0.5) / mCount;
      const px = x1 + dx * f - nx * inSign * (thick * 0.32);
      const pz = z1 + dz * f - nz * inSign * (thick * 0.32);
      const mw = actualStep * 0.56;
      B.box('stone', 0.62, 0.85, mw, px, h + 0.72, pz, ang, 0, 0, 0.38, stT, false);
      B.box('stoneDark', 0.74, 0.18, mw + 0.12, px, h + 1.20, pz, ang, 0, 0, 0.38, dkT, false);
    }

    const bCount = Math.max(1, Math.floor(len / 5.4));
    for (let i = 1; i <= bCount; i++) {
      const f = i / (bCount + 1);
      const bx = x1 + dx * f - nx * inSign * (thick * 0.55);
      const bz = z1 + dz * f - nz * inSign * (thick * 0.55);
      B.box('stoneDark', 0.88, h * 0.78, 0.96, bx, h * 0.39, bz, ang, 0, 0, 0.36, dkT);
      B.box('stoneDark', 0.72, 0.35, 0.84, bx, h * 0.82, bz, ang, 0, 0, 0.36, dkT, false);
    }

    if (h >= 3.8) {
      const wx = mx + nx * inSign * (thick * 0.5 + 0.52);
      const wz = mz + nz * inSign * (thick * 0.5 + 0.52);
      B.box('timber', 1.15, 0.22, len - 0.4, wx, h - 0.65, wz, ang, 0, 0, 0.42, null, false);
      const postN = Math.max(2, Math.floor(len / 4.2));
      for (let i = 1; i <= postN; i++) {
        const f = i / (postN + 1);
        const px = x1 + dx * f + nx * inSign * (thick * 0.5 + 0.86);
        const pz = z1 + dz * f + nz * inSign * (thick * 0.5 + 0.86);
        B.box('timber', 0.24, h - 0.7, 0.24, px, (h - 0.7) * 0.5, pz, ang, 0, 0, 0.45);
      }
    }

    if (obstacles) {
      const cN = Math.max(1, Math.ceil(len / 2.4));
      for (let i = 0; i <= cN; i++) {
        const f = i / cN;
        obstacles.push({ x: x1 + dx * f, z: z1 + dz * f, r: thick * 0.68 });
      }
    }
  }

  function addCornerWatchtower(B, obstacles, x, z, opts) {
    const low = opts && opts.low;
    const segs = low ? 8 : 14;
    const r = (opts && opts.radius) || 3.1, h = (opts && opts.height) || 7.6, coneH = 4.4;
    B.cyl('stoneDark', r + 0.18, r + 0.48, 1.35, segs, x, 0.675, z, 0, 0, 0, 0.34);
    B.cyl('stone', r, r + 0.12, h, segs, x, h * 0.5, z, 0, 0, 0, 0.33);
    B.cyl('stoneDark', r + 0.28, r + 0.14, 0.42, segs, x, h * 0.56, z, 0, 0, 0, 0.36, null, false);
    B.cyl('stoneDark', r + 0.48, r + 0.12, 0.78, segs, x, h + 0.18, z, 0, 0, 0, 0.36, null, false);
    B.cyl('stone', r + 0.46, r + 0.46, 0.92, segs, x, h + 0.96, z, 0, 0, 0, 0.36, null, false);
    B.cone('slate', r + 0.85, coneH, segs, x, h + 1.32 + coneH * 0.5, z, 0, 0.42);
    B.cyl('gold', 0.08, 0.22, 0.95, 6, x, h + 1.32 + coneH + 0.32, z, 0, 0, 0, 0.5, null, false);
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI * 0.5) + Math.PI * 0.25;
      const wx = x + Math.sin(a) * (r + 0.08), wz = z + Math.cos(a) * (r + 0.08);
      B.box('stoneDark', 0.95, 1.48, 0.22, wx, h * 0.76, wz, a, 0, 0, 0.4, null, false);
      B.panel('windowGlow', 0.66, 1.12, 0.28, wx, h * 0.76, wz, a, 0, 0);
    }
    if (obstacles) obstacles.push({ x, z, r: r + 0.35 });
  }

  function addBastionGatehouse(B, obstacles, gx, gz, spanW, yaw, opts) {
    const o = opts || {};
    const towerW = o.towerW || 3.8, towerH = o.towerH || 7.0, clearH = o.clearH || 4.35;
    const halfSpan = spanW * 0.5, tOff = halfSpan + towerW * 0.5;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => [gx + lx * cosY + lz * sinY, gz - lx * sinY + lz * cosY];

    [-1, 1].forEach((side) => {
      const [tx, tz] = toWorld(side * tOff, 0);
      B.box('stoneDark', towerW + 0.55, 1.15, towerW + 0.55, tx, 0.575, tz, yaw, 0, 0, 0.34);
      B.box('stone', towerW, towerH, towerW, tx, towerH * 0.5, tz, yaw, 0, 0, 0.34);
      B.box('stoneDark', towerW + 0.45, 0.55, towerW + 0.45, tx, towerH + 0.15, tz, yaw, 0, 0, 0.36, null, false);
      const mw = 0.85, mOff = towerW * 0.5 + 0.02;
      [[-mOff, -mOff], [0, -mOff], [mOff, -mOff], [-mOff, mOff], [0, mOff], [mOff, mOff], [-mOff, 0], [mOff, 0]].forEach(([mx, mz]) => {
        const [wx, wz] = toWorld(side * tOff + mx, mz);
        B.box('stone', mw, 0.88, mw, wx, towerH + 0.82, wz, yaw, 0, 0, 0.4, null, false);
        B.box('stoneDark', mw + 0.12, 0.16, mw + 0.12, wx, towerH + 1.30, wz, yaw, 0, 0, 0.4, null, false);
      });
      [-1, 1].forEach((face) => {
        const [bx, bz] = toWorld(side * tOff, face * (towerW * 0.5 + 0.16));
        B.panel('banner', 1.35, 3.05, 0.08, bx, 3.75, bz, yaw, 0, 0);
        B.box('gold', 1.58, 0.14, 0.16, bx, 5.32, bz, yaw, 0, 0, 0.5, null, false);
        const [wx, wz] = toWorld(side * tOff, face * (towerW * 0.5 + 0.05));
        B.panel('windowGlow', 0.52, 0.92, 0.18, wx, 6.05, wz, yaw, 0, 0);
      });
      if (obstacles) obstacles.push({ x: tx, z: tz, r: towerW * 0.58 });
    });

    const bridgeH = 1.95, bridgeD = 2.6;
    const [bx, bz] = toWorld(0, 0);
    B.box('stone', spanW + 0.6, bridgeH, bridgeD, bx, clearH + bridgeH * 0.5 + 0.35, bz, yaw, 0, 0, 0.34, null, false);
    B.box('stoneDark', spanW + 0.8, 0.34, bridgeD + 0.36, bx, clearH + bridgeH + 0.42, bz, yaw, 0, 0, 0.36, null, false);
    for (let i = 0; i < 5; i++) {
      const frac = i / 4, ax = (halfSpan - 0.35) * (1 - frac * 0.58), ah = 1.15 * (1 - frac * 0.62);
      const ay = clearH - ah * 0.42 + frac * 0.38;
      [-1, 1].forEach((side) => {
        const [sx, sz] = toWorld(side * ax, 0);
        B.box('stoneDark', 0.95, ah, bridgeD + 0.18, sx, ay, sz, yaw, 0, side * 0.32 * frac, 0.38, null, false);
      });
    }
    [-1, 1].forEach((face) => {
      const [kx, kz] = toWorld(0, face * (bridgeD * 0.5 + 0.14));
      B.box('gold', 0.95, 1.05, 0.18, kx, clearH + 1.05, kz, yaw, 0, 0, 0.5, null, false);
    });
    const bMerlons = Math.max(3, Math.floor(spanW / 1.7));
    for (let i = 0; i < bMerlons; i++) {
      const lx = -halfSpan + ((i + 0.5) / bMerlons) * spanW;
      [-1, 1].forEach((face) => {
        const [mx, mz] = toWorld(lx, face * (bridgeD * 0.40));
        B.box('stone', 0.82, 0.72, 0.46, mx, clearH + bridgeH + 0.92, mz, yaw, 0, 0, 0.38, null, false);
      });
    }
    const barCount = Math.max(5, Math.floor(spanW / 0.85));
    for (let i = 0; i < barCount; i++) {
      const lx = -halfSpan + 0.5 + (i / (barCount - 1)) * (spanW - 1.0);
      const [px, pz] = toWorld(lx, 0);
      B.box('iron', 0.11, 1.15, 0.11, px, clearH + 0.05, pz, yaw, 0, 0, 0.5, null, false);
    }
    B.box('iron', spanW - 0.4, 0.14, 0.16, bx, clearH + 0.20, bz, yaw, 0, 0, 0.5, null, false);
    B.box('iron', spanW - 0.4, 0.14, 0.16, bx, clearH - 0.32, bz, yaw, 0, 0, 0.5, null, false);
  }

  function addMedievalLodge(B, obstacles, x, z, yaw, opts) {
    const o = opts || {};
    const w = o.w || 6.4, d = o.d || 8.2, hBase = o.hBase || 1.45, hUpper = o.hUpper || 2.35, roofH = o.roofH || 2.9;
    const roofMat = o.roofMat || 'slate';
    const baseMat = o.baseMat || 'stone';
    const upperMat = o.upperMat || 'plaster';
    const winMat = o.winMat || 'windowGlow';
    const baseT = o.baseTint || null, upperT = o.upperTint || null, roofT = o.roofTint || null;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => [x + lx * cosY + lz * sinY, z - lx * sinY + lz * cosY];

    B.box('stoneDark', w + 0.32, 0.42, d + 0.32, x, 0.21, z, yaw, 0, 0, 0.36, baseT);
    B.box(baseMat, w, hBase, d, x, hBase * 0.5, z, yaw, 0, 0, 0.35, baseT);
    const uw = w + 0.28, ud = d + 0.28;
    B.box(upperMat, uw, hUpper, ud, x, hBase + hUpper * 0.5, z, yaw, 0, 0, 0.28, upperT);
    B.box(o.trimMat || 'timber', uw + 0.14, 0.24, ud + 0.14, x, hBase + 0.06, z, yaw, 0, 0, 0.42, null, false);

    const roofY = hBase + hUpper;
    if (o.flatRoof) {
      // Sun-baked Badlands Adobe / Aether Tech Bunker flat roof with parapet & overhang
      B.box(baseMat, uw + 0.32, 0.42, ud + 0.32, x, roofY + 0.21, z, yaw, 0, 0, 0.36, baseT, false);
      B.box(o.trimMat || 'stoneDark', uw + 0.48, 0.22, ud + 0.48, x, roofY + 0.52, z, yaw, 0, 0, 0.38, roofT, false);
      if (o.accentGlow) {
        B.box(o.accentGlow, uw + 0.38, 0.14, ud + 0.38, x, roofY + 0.36, z, yaw, 0, 0, 0.5, null, false);
      }
      if (o.desertShade) {
        const [sx, sz] = toWorld(0, d * 0.5 + 1.5);
        B.box('canvasCrimson', w * 0.9, 0.14, 2.8, sx, hBase + 1.45, sz, yaw, 0.20, 0, 0.34, null, false);
        [-1, 1].forEach((side) => {
          const [px, pz] = toWorld(side * w * 0.40, d * 0.5 + 2.65);
          B.box('timber', 0.22, hBase + 1.2, 0.22, px, (hBase + 1.2) * 0.5, pz, yaw, 0, 0, 0.45);
        });
      }
    } else {
      B.gableRoof(roofMat, upperMat, uw, roofH, ud, 0.58, x, roofY, z, yaw, 0.44, roofT, upperT);
      if (o.snowCap) {
        B.gableRoof('snow', null, uw + 0.18, roofH * 0.92, ud + 0.18, 0.52, x, roofY + 0.18, z, yaw, 0.4);
      }
      B.box(o.trimMat || 'timber', 0.26, 0.24, ud + 1.24, x, roofY + roofH + (o.snowCap ? 0.12 : 0.04), z, yaw, 0, 0, 0.45, null, false);
    }

    // Timber bents, verge boards and the recessed door surround all join
    // the existing material batches. These small details have no collision.
    if (!o.low && !o.flatRoof) {
      const trim = o.trimMat || 'timber';
      const beam = (lx, y, lz, width, height, depth, tilt = 0, roll = 0) => {
        const [bx, bz] = toWorld(lx, lz);
        B.box(trim, width, height, depth, bx, y, bz, yaw, tilt, roll, 0.46, [0.73, 0.66, 0.62], false);
      };
      const front = ud / 2 + 0.06, side = uw / 2, mid = hBase + hUpper / 2;
      beam(0, roofY, 0, uw + 0.36, 0.22, ud + 0.36);
      beam(0, 2.53, front + 0.09, 2.24, 0.21, 0.26);
      for (const s of [-1, 1]) {
        beam(s * 0.88, 1.33, front + 0.09, 0.16, 2.28, 0.2);
        beam(s * (side + 0.03), mid, 0, 0.18, hUpper, 0.2);
        const angle = Math.atan2(roofH, side + 0.58);
        for (const end of [-1, 1]) {
          beam(s * side, mid, end * ud / 2, 0.22, hUpper, 0.22);
          beam(s * (side + 0.58) / 2, roofY + roofH / 2, end * (front + 0.49),
               Math.hypot(side + 0.58, roofH), 0.17, 0.15, 0, -s * angle);
          beam(s * side, roofY - 0.51, end * (ud / 2 - 0.5), 0.16, 1.36, 0.14, -end * 0.79);
          beam(s * (side - 0.42), roofY - 0.42, end * front, 0.14, 1.14, 0.15, 0, s * 0.79);
          beam(s * 0.79, roofY + roofH * 0.33, end * front, 0.14, roofH * 0.66, 0.14);
        }
      }
    }
    const [dx, dz] = toWorld(0, d * 0.5 + 0.14);
    const [stx, stz] = toWorld(0, d * 0.5 + 0.55);
    const [hdx, hdz] = toWorld(0.45, d * 0.5 + 0.24);
    B.box('stoneDark', 2.2, 0.26, 1.05, stx, 0.13, stz, yaw, 0, 0, 0.4, baseT);
    B.box(o.doorMat || 'timber', 1.65, 2.35, 0.24, dx, 1.25, dz, yaw, 0, 0, 0.45);
    B.box('iron', 0.16, 0.16, 0.22, hdx, 1.15, hdz, yaw, 0, 0, 0.5, null, false);

    const winSpots = [
      [-w * 0.28, hBase + 1.15, ud * 0.5 + 0.04, yaw],
      [w * 0.28, hBase + 1.15, ud * 0.5 + 0.04, yaw],
      [uw * 0.5 + 0.04, hBase + 1.15, -d * 0.22, yaw + Math.PI * 0.5],
      [uw * 0.5 + 0.04, hBase + 1.15, d * 0.22, yaw + Math.PI * 0.5],
      [-uw * 0.5 - 0.04, hBase + 1.15, -d * 0.22, yaw - Math.PI * 0.5],
      [-uw * 0.5 - 0.04, hBase + 1.15, d * 0.22, yaw - Math.PI * 0.5]
    ];
    if (!o.flatRoof) winSpots.push([0, roofY + roofH * 0.42, ud * 0.5 + 0.04, yaw]);
    winSpots.forEach(([lx, ly, lz, wyaw]) => {
      const [wx, wz] = toWorld(lx, lz);
      if (!o.low) {
        B.box(o.trimMat || 'timber', 1.13, 1.25, 0.12, wx, ly, wz, wyaw, 0, 0, 0.42, null, false);
        B.box(o.trimMat || 'timber', 1.34, 0.1, 0.39, wx, ly + 0.62, wz, wyaw, 0.19, 0, 0.42, null, false);
      }
      B.panel(winMat, 0.95, 1.05, 0.16, wx, ly, wz, wyaw, 0, 0);
      B.box(o.trimMat || 'timber', 1.12, 0.16, 0.26, wx, ly - 0.56, wz, wyaw, 0, 0, 0.45, null, false);
    });

    if (o.chimney !== false && !o.flatRoof) {
      const [cx, cz] = toWorld(-w * 0.34, -d * 0.26);
      const chH = roofY + roofH + 1.25;
      B.box(baseMat, 1.28, chH, 1.28, cx, chH * 0.5, cz, yaw, 0, 0, 0.36, baseT);
      B.box('stoneDark', 1.54, 0.28, 1.54, cx, chH + 0.12, cz, yaw, 0, 0, 0.4, baseT, false);
    }

    if (o.spire) {
      const [sx, sz] = toWorld(0, d * 0.18);
      const spY = roofY + (o.flatRoof ? 0.55 : roofH - 0.35);
      B.box(o.trimMat || 'timber', 2.05, 1.85, 2.05, sx, spY + 0.92, sz, yaw, 0, 0, 0.42, null, false);
      B.panel(winMat, 1.25, 1.15, 2.12, sx, spY + 0.92, sz, yaw, 0, 0);
      B.panel(winMat, 2.12, 1.15, 1.25, sx, spY + 0.92, sz, yaw, 0, 0);
      B.cone(roofMat, 1.72, 2.85, 4, sx, spY + 1.85 + 1.42, sz, yaw + Math.PI * 0.25, 0.44, roofT);
      B.cyl('gold', 0.06, 0.16, 0.85, 6, sx, spY + 4.95, sz, 0, 0, 0, 0.5, null, false);
    }

    if (o.forge) {
      const [ax, az] = toWorld(0, d * 0.5 + 1.85);
      B.box('slate', w * 0.88, 0.22, 3.6, ax, 3.15, az, yaw, 0.24, 0, 0.42, null, false);
      [-1, 1].forEach((side) => {
        const [px, pz] = toWorld(side * (w * 0.38), d * 0.5 + 3.25);
        B.box('timber', 0.28, 2.85, 0.28, px, 1.42, pz, yaw, 0, 0, 0.45);
      });
      // Stone Forge Hearth + Layered Glowing Coal Bed + Heated Ingot + Leather Bellows
      const [fx, fz] = toWorld(-w * 0.24, d * 0.5 + 1.45);
      const [fhx, fhz] = toWorld(-w * 0.24, d * 0.5 + 1.25);
      B.box('stone', 2.05, 1.25, 1.75, fx, 0.625, fz, yaw, 0, 0, 0.38);
      B.box('stoneDark', 1.85, 1.85, 1.45, fhx, 2.15, fhz, yaw, 0, 0, 0.38, null, false);
      B.box('iron', 2.12, 0.12, 1.82, fx, 1.27, fz, yaw, 0, 0, 0.5, null, false);
      B.box('emberGlow', 1.24, 0.32, 1.02, fx, 1.38, fz, yaw, 0, 0, 0.5, null, false);
      B.dome('emberGlow', 0.44, 1.15, 0.58, 0.92, 7, fx, 1.46, fz, yaw, 0, 0, [1.18, 0.92, 0.65], false);
      const [igx, igz] = toWorld(-w * 0.24 + 0.18, d * 0.5 + 1.82);
      B.box('emberGlow', 0.14, 0.08, 0.64, igx, 1.50, igz, yaw + 0.22, -0.14, 0, 0.5, [1.25, 1.0, 0.72], false);
      // Oak & dark leather bellows flanking the left side of the firebox
      const [blx, blz] = toWorld(-w * 0.44, d * 0.5 + 1.45);
      B.box('timber', 0.44, 0.56, 0.68, blx, 0.28, blz, yaw, 0, 0, 0.45);
      B.box('timber', 0.56, 0.12, 0.84, blx, 0.82, blz, yaw, 0.18, -0.18, 0.48, [0.95, 0.82, 0.68], false);
      B.box('stoneDark', 0.46, 0.34, 0.72, blx, 0.66, blz, yaw, 0.06, -0.10, 0.5, [0.68, 0.46, 0.34], false);

      // Master Blacksmith Anvil Station (clear of forge wall, hearth & Kaelen!)
      const [avx, avz] = toWorld(w * 0.20, d * 0.5 + 2.35);
      addSculptedAnvil(B, avx, avz, yaw + 0.38, true);
      if (obstacles) obstacles.push({ x: avx, z: avz, r: 0.68 });

      // Iron-Hooped Water Quenching Barrel
      const [qbx, qbz] = toWorld(w * 0.42, d * 0.5 + 2.05);
      addQuenchingBarrel(B, qbx, qbz);
      if (obstacles) obstacles.push({ x: qbx, z: qbz, r: 0.48 });

      // Master Forged Weapon & Shield Rack under the forge eaves
      const [wrx, wrz] = toWorld(w * 0.34, d * 0.5 + 0.65);
      addWeaponRack(B, wrx, wrz, yaw, !!o.low);
    }

    if (obstacles) {
      const span = Math.max(0, (d - w) * 0.36);
      if (span > 0.6) {
        const [a1, b1] = toWorld(0, -span), [a2, b2] = toWorld(0, span);
        obstacles.push({ x: a1, z: b1, r: w * 0.54 }, { x: a2, z: b2, r: w * 0.54 });
      } else {
        obstacles.push({ x, z, r: Math.max(w, d) * 0.52 });
      }
    }
  }

  function addSculptedAnvil(B, x, z, yaw, glowingBlank = true) {
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toW = (lx, lz) => [x + lx * cosY + lz * sinY, z - lx * sinY + lz * cosY];
    // Seasoned oak chopping stump with forged iron reinforcement hoop
    B.cyl('timber', 0.36, 0.43, 0.54, 7, x, 0.27, z, yaw, 0, 0, 0.48, [0.92, 0.84, 0.74]);
    B.cyl('iron', 0.39, 0.39, 0.06, 7, x, 0.44, z, yaw, 0, 0, 0.5, null, false);
    // Anvil flared foot, sculpted waist, hardened face, tapered horn & heel
    B.box('iron', 0.60, 0.12, 0.38, x, 0.60, z, yaw, 0, 0, 0.5, [0.88, 0.90, 0.96]);
    B.box('iron', 0.38, 0.18, 0.24, x, 0.75, z, yaw, 0, 0, 0.5, [0.78, 0.82, 0.90]);
    B.box('iron', 0.78, 0.18, 0.34, x, 0.91, z, yaw, 0, 0, 0.5, [1.20, 1.24, 1.32], false);
    const [hx, hz] = toW(0.56, 0);
    B.cyl('iron', 0.03, 0.14, 0.42, 6, hx, 0.92, hz, yaw, 0, -Math.PI * 0.5, 0.5, [1.18, 1.22, 1.30], false);
    const [ex, ez] = toW(-0.46, 0);
    B.box('iron', 0.20, 0.13, 0.26, ex, 0.935, ez, yaw, 0, 0, 0.5, [1.12, 1.16, 1.24], false);
    if (glowingBlank) {
      // Glowing white-hot steel blade blank + resting iron tongs
      B.box('emberGlow', 0.52, 0.045, 0.095, x, 1.022, z, yaw + 0.22, 0, 0, 0.5, [1.22, 0.96, 0.68], false);
      const [tx, tz] = toW(-0.22, 0.12);
      B.box('iron', 0.34, 0.035, 0.05, tx, 1.018, tz, yaw - 0.35, 0, 0, 0.5, [0.76, 0.80, 0.88], false);
    }
  }

  function addQuenchingBarrel(B, x, z) {
    B.cyl('timber', 0.36, 0.32, 0.78, 8, x, 0.39, z, 0, 0, 0, 0.46, [0.94, 0.86, 0.76]);
    B.cyl('iron', 0.375, 0.365, 0.065, 8, x, 0.22, z, 0, 0, 0, 0.5, null, false);
    B.cyl('iron', 0.375, 0.375, 0.065, 8, x, 0.60, z, 0, 0, 0, 0.5, null, false);
    B.cyl('timber', 0.365, 0.365, 0.045, 8, x, 0.775, z, 0, 0, 0, 0.48, [0.78, 0.70, 0.60], false);
    B.cyl('fairyPool', 0.31, 0.31, 0.04, 8, x, 0.735, z, 0, 0, 0, 0.5, [1.12, 1.32, 1.42], false);
  }

  function addWeaponRack(B, x, z, yaw, low) {
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toW = (lx, lz) => [x + lx * cosY + lz * sinY, z - lx * sinY + lz * cosY];
    [-0.68, 0.68].forEach((sx) => {
      const [px, pz] = toW(sx, 0);
      B.box('timber', 0.13, 1.54, 0.13, px, 0.77, pz, yaw, 0, 0, 0.48);
      B.box('timber', 0.16, 0.12, 0.62, px, 0.06, pz, yaw, 0, 0, 0.48);
    });
    B.box('timber', 1.52, 0.10, 0.10, x, 0.44, z, yaw, 0, 0, 0.48, null, false);
    B.box('timber', 1.52, 0.10, 0.10, x, 1.22, z, yaw, 0, 0, 0.48, null, false);
    // Golden Greatsword
    const [s1x, s1z] = toW(-0.36, 0.10);
    B.box('timber', 0.055, 0.28, 0.055, s1x, 0.42, s1z, yaw, -0.14, 0, 0.5, null, false);
    B.box('gold', 0.40, 0.065, 0.065, s1x, 0.58, s1z, yaw, -0.14, 0, 0.5, null, false);
    B.box('gold', 0.105, 1.02, 0.036, s1x, 1.12, s1z, yaw, -0.14, 0, 0.5, [1.12, 1.08, 0.96], false);
    // Forged Iron Battleaxe
    const [s2x, s2z] = toW(0.02, 0.10);
    B.cyl('timber', 0.038, 0.038, 1.36, 5, s2x, 0.78, s2z, yaw, -0.14, 0, 0.5, null, false);
    B.box('iron', 0.40, 0.24, 0.055, s2x, 1.28, s2z, yaw, -0.14, 0, 0.5, [1.22, 1.26, 1.34], false);
    // Gilded Heater Shield
    if (!low) {
      const [s3x, s3z] = toW(0.42, 0.14);
      B.box('slate', 0.46, 0.62, 0.065, s3x, 0.88, s3z, yaw, -0.16, 0, 0.5, [1.05, 1.10, 1.24], false);
      B.box('gold', 0.50, 0.065, 0.08, s3x, 1.17, s3z, yaw, -0.16, 0, 0.5, null, false);
      B.box('gold', 0.15, 0.15, 0.09, s3x, 0.88, s3z, yaw, -0.16, Math.PI * 0.25, 0.5, null, false);
    }
  }

  function addMarketStall(B, obstacles, x, z, yaw, matKey, opts) {
    const o = opts || {};
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => [x + lx * cosY + lz * sinY, z - lx * sinY + lz * cosY];
    // Open trestle with recessed planks, a framed apron and brass straps.
    const plank = (key, w,h,d, u,py,v, tilt=0, tint=null) => {
      const [px,pz] = toWorld(u,v);
      B.box(key,w,h,d,px,py,pz,yaw,0,tilt,.53,tint,false);
    };
    plank('timber',3.21,.75,1.24,0,.54,0,0,[.82,.74,.69]);
    plank('timber',3.56,.12,1.68,0,.99,0);
    plank('iron',3.50,.045,1.64,0,.913,0);
    for (const v of [-.68,.68]) {
      const ph = v < 0 ? 2.72 : 2.355;
      plank('timber',3.7,.11,.12,0,ph-.075,v);
      for (const u of [-1.58,1.58]) {
        plank('timber',.16,ph,.16,u,ph*.5,v);
        plank('iron',.21,.19,.21,u,.103,v);
        plank('gold',.19,.05,.19,u,ph-.21,v);
        plank('timber',.105,.68,.10,u*.86,ph-.34,v,Math.sign(u)*.78);
      }
    }
    for (const u of [-1.46,0,1.46]) plank('timber',.11,.77,.085,u,.54,.66);
    for (const y of [.20,.84]) plank('timber',3.17,.10,.10,0,y,.67);
    for (const u of [-.69,.69]) plank('gold',.15,.15,.045,u,.53,.65,.785,[.81,.71,.52]);

    // One continuous piece of striped cloth. Each of the six panels has a
    // dipped hem and shallow folds between the two tensioned rails.
    const cloth = new T.PlaneGeometry(3.85,1,24,5);
    const pos = cloth.attributes.position;
    for (let i=0; i<pos.count; i++) {
      const u = i%25, row = Math.floor(i/25), v = Math.min(row,4)/4;
      const fold = Math.sin(Math.PI*(u%4)/4);
      const hem = row===5;
      const y = 3.05 - .58*v - .17*Math.sin(Math.PI*v) - .038*fold
              - (hem ? .19+.12*fold : 0);
      pos.setXYZ(i,pos.getX(i),y,-1.17 + 2.34*v + (hem ? .036*fold : 0));
    }
    cloth.computeVertexNormals();
    B.pushGeo(matKey || 'canvasNavy',cloth,x,0,z,yaw,0,0,[.87,.84,.80],false);
    cloth.dispose();
    const [ltx,ltz] = toWorld(1.56,.92);
    plank('iron',.065,.09,.42,1.56,2.24,.87);
    B.panel('windowGlow',.22,.31,.22,ltx,1.98,ltz,yaw);
    B.cone('iron',.21,.12,4,ltx,2.18,ltz,yaw+Math.PI*.25);
    plank('iron',.27,.055,.27,1.56,1.81,.92);
    plank('gold',.11,.08,.11,1.56,1.76,.92);

    const kind = o.kind || 'provisions';
    if (kind === 'apothecary') {
      // Glowing Ruby, Sapphire & Emerald Potion Flasks on oak display tray + Scrolls + Brass Scale
      const [tx, tz] = toWorld(-0.78, 0.10);
      B.box('timber', 1.18, 0.07, 0.72, tx, 1.085, tz, yaw + 0.08, 0, 0, 0.5, [0.95, 0.86, 0.76], false);
      [
        [-1.12, 0.18, 'emberGlow', [1.18, 0.28, 0.36], 0.24],
        [-0.86, 0.04, 'crystalGlow', [0.55, 1.05, 1.25], 0.30],
        [-0.60, 0.20, 'foliage', [0.75, 1.38, 0.72], 0.22],
        [-0.42, 0.02, 'crystalGlow', [0.95, 0.62, 1.35], 0.27],
        [-0.98, -0.12, 'emberGlow', [1.22, 0.52, 0.22], 0.20]
      ].forEach(([lx, lz, mk, ct, vh]) => {
        const [vx2, vz2] = toWorld(lx, lz);
        B.cyl(mk, 0.055, 0.095, vh, 6, vx2, 1.12 + vh * 0.5, vz2, yaw, 0, 0, 0.5, ct, false);
        B.cyl('gold', 0.042, 0.042, 0.055, 5, vx2, 1.12 + vh + 0.025, vz2, yaw, 0, 0, 0.5, null, false);
      });
      // Brass Balance Scale & Rolled Parchment Scrolls
      const [scx, scz] = toWorld(0.32, -0.05);
      B.cyl('gold', 0.14, 0.18, 0.06, 6, scx, 1.08, scz, 0, 0, 0, 0.5, null, false);
      B.cyl('gold', 0.03, 0.035, 0.52, 5, scx, 1.34, scz, 0, 0, 0, 0.5, null, false);
      B.box('gold', 0.54, 0.035, 0.035, scx, 1.56, scz, yaw, 0, 0, 0.5, null, false);
      [-0.24, 0.24].forEach((side) => {
        const [px, pz] = toWorld(0.32 + side, -0.05);
        B.cyl('gold', 0.11, 0.08, 0.045, 6, px, 1.32, pz, 0, 0, 0, 0.5, null, false);
      });
      [[0.92, 0.12, 0.16], [1.06, -0.08, -0.22], [1.14, 0.08, 0.08]].forEach(([lx, lz, rr], i) => {
        const [rx, rz] = toWorld(lx, lz);
        B.cyl('plaster', 0.065, 0.065, 0.52, 6, rx, 1.12 + (i === 2 ? 0.11 : 0), rz, yaw + rr, 0, Math.PI * 0.5, 0.5, [1.04, 1.0, 0.90], false);
        B.cyl('canvasCrimson', 0.072, 0.072, 0.06, 6, rx, 1.12 + (i === 2 ? 0.11 : 0), rz, yaw + rr, 0, Math.PI * 0.5, 0.5, null, false);
      });
      if (!o.low) {
        const [bx, bz] = toWorld(-2.02, 0.12);
        B.cyl('timber', 0.28, 0.25, 0.64, 7, bx, 0.32, bz, 0, 0, 0, 0.48);
        B.cyl('iron', 0.29, 0.29, 0.05, 7, bx, 0.48, bz, 0, 0, 0, 0.5, null, false);
      }
    } else if (kind === 'armory') {
      // Rolled Fine Silk Bolts + Gilded Reliquary Coffer + Chalice + Propped Heater Shield
      [
        [-1.08, 0.02, 'canvasNavy', 1.16],
        [-0.86, 0.08, 'canvasCrimson', 1.16],
        [-0.96, 0.04, 'gold', 1.34]
      ].forEach(([lx, lz, mk, py]) => {
        const [rx, rz] = toWorld(lx, lz);
        B.cyl(mk, 0.11, 0.11, 0.74, 7, rx, py, rz, yaw + 0.12, Math.PI * 0.5, 0, 0.5, null, false);
      });
      const [cfx, cfz] = toWorld(0.08, -0.02);
      B.box('timber', 0.66, 0.32, 0.44, cfx, 1.21, cfz, yaw - 0.08, 0, 0, 0.5, [0.78, 0.58, 0.42], false);
      B.box('gold', 0.69, 0.07, 0.47, cfx, 1.34, cfz, yaw - 0.08, 0, 0, 0.5, null, false);
      const [chx, chz] = toWorld(0.84, 0.12);
      B.cyl('gold', 0.12, 0.07, 0.24, 7, chx, 1.24, chz, 0, 0, 0, 0.5, null, false);
      B.cyl('gold', 0.10, 0.12, 0.06, 7, chx, 1.09, chz, 0, 0, 0, 0.5, null, false);
      const [shx, shz] = toWorld(1.18, -0.08);
      B.box('slate', 0.46, 0.58, 0.07, shx, 1.34, shz, yaw - 0.32, -0.22, 0, 0.5, [1.06, 1.12, 1.26], false);
      B.box('gold', 0.16, 0.16, 0.09, shx, 1.34, shz, yaw - 0.32, -0.22, Math.PI * 0.25, 0.5, null, false);
    } else {
      // Provisions Stall: Market Produce Crate, Crusty Bread Loaves, Golden Cheese Wheel & Grain Sacks
      const [c1x, c1z] = toWorld(-0.92, 0.06), [c2x, c2z] = toWorld(0.82, -0.04);
      B.box('timber', 0.78, 0.36, 0.64, c1x, 1.23, c1z, yaw + 0.14, 0, 0, 0.55, [1.08, 0.94, 0.80], false);
      [[-0.18, -0.10], [0.16, -0.08], [0.0, 0.12], [-0.12, 0.14], [0.20, 0.12]].forEach(([dx, dz], idx) => {
        const [ax, az] = toWorld(-0.92 + dx, 0.06 + dz);
        B.dome(idx % 2 === 0 ? 'canvasCrimson' : 'foliage', 0.13, 1.0, 0.88, 1.0, 6, ax, 1.40, az, 0, 0, 0, idx % 2 === 0 ? [1.22, 0.48, 0.42] : [1.05, 1.28, 0.65], false);
      });
      // Golden Cheese Wheel + Crusty Bread Loaves
      const [chx, chz] = toWorld(0.02, 0.10);
      B.cyl('gold', 0.24, 0.24, 0.15, 8, chx, 1.13, chz, yaw, 0, 0, 0.5, [1.14, 1.02, 0.68], false);
      [[-0.08, -0.22], [0.24, -0.24]].forEach(([dx, dz]) => {
        const [bx, bz] = toWorld(dx, dz);
        B.dome('shingleWarm', 0.18, 1.38, 0.68, 0.86, 6, bx, 1.06, bz, yaw + 0.22, 0, 0, [1.24, 1.06, 0.82], false);
      });
      B.box('timber', 0.78, 0.42, 0.64, c2x, 1.26, c2z, yaw - 0.12, 0, 0, 0.55, [0.96, 0.86, 0.75], false);
      B.dome('foliage', 0.30, 1.1, 0.65, 0.95, 6, c2x, 1.44, c2z, yaw, 0, 0, [1.12, 0.86, 0.44], false);
      if (!o.low) {
        const [sk1x, sk1z] = toWorld(-1.12, 0.98), [sk2x, sk2z] = toWorld(-0.62, 1.02);
        // Cinched linen sacks, with a gathered neck above the binding.
        for (const [sx,sz,s] of [[sk1x,sk1z,1],[sk2x,sk2z,.82]]) {
          const points = [[.19,0],[.29,.10],[.28,.36],[.21,.51],[.072,.58],[.13,.69],[.05,.67]];
          const sack = new T.LatheGeometry(points.map(([r,h]) => new T.Vector2(r*s,h*s)),9);
          B.pushGeo('plaster',sack,sx,0,sz,yaw,0,.09,[1.18,.89,.56]);
          sack.dispose();
          B.cyl('timber',.09*s,.10*s,.05,8,sx-.05*s*cosY,.58*s,sz+.05*s*sinY,yaw);
        }
      }
    }
    if (obstacles) obstacles.push({ x, z, r: 1.85 });
  }

  function addStreetLantern(B, game, x, z, glowTex, phase, armYaw = 0) {
    const dx = Math.cos(armYaw), dz = -Math.sin(armYaw);
    // The glass itself glows. Keep the tall flame shader for open braziers.
    const lx = x+dx*.68, lz = z+dz*.68;
    B.cyl('stoneDark',.24,.40,.38,8,x,.19,z,armYaw);
    B.cyl('iron',.19,.27,.12,8,x,.44,z,armYaw);
    B.cyl('timber',.112,.16,2.89,8,x,1.93,z,armYaw);
    for (const h of [.56,2.91,3.32]) B.cyl('gold',.164,.17,.05,8,x,h,z,armYaw);
    B.cone('iron',.19,.29,6,x,3.51,z,armYaw);
    B.box('iron',.94,.09,.11,x+dx*.33,3.30,z+dz*.33,armYaw);
    B.box('iron',.5,.065,.07,x+dx*.2,3.13,z+dz*.2,armYaw,0,.74);
    B.panel('windowGlow',.30,.41,.30,lx,2.91,lz,armYaw);
    B.cone('iron',.33,.20,4,lx,3.21,lz,armYaw+Math.PI*.25);
    B.cyl('iron',.32,.23,.09,4,lx,2.68,lz,armYaw+Math.PI*.25);
    B.cyl('gold',.09,.025,.15,6,lx,2.56,lz);
  }

  function addCampfireAndBenches(B, game, obstacles, x, z, glowTex, phase, theme) {
    const th = theme || {};
    const by = th.baseY || 0;
    const bRad = th.benchRad || 2.55;
    const emberMat = th.fireMat || 'emberGlow';
    const stoneMat = th.stoneMat || 'stoneDark';
    const stoneT = th.stoneTint || null;
    const benchMat = th.benchMat || 'timber';
    const benchT = th.benchTint || null;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      B.cyl(stoneMat, 0.24, 0.32, 0.34, 6, x + Math.cos(a) * 0.92, by + 0.17, z + Math.sin(a) * 0.92, a, 0, 0, 0.45, stoneT);
    }
    B.cyl(emberMat, 0.68, 0.82, 0.18, 8, x, by + 0.10, z, 0, 0, 0, 0.5, null, false);
    if (emberMat === 'emberGlow') {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI + 0.25;
        B.cyl('timber', 0.11, 0.13, 1.25, 5, x, by + 0.24, z, a, Math.PI * 0.42, 0, 0.45, [0.75, 0.62, 0.52]);
      }
      // Wrought-iron cooking tripod + suspended cast-iron camp cauldron
      for (let t = 0; t < 3; t++) {
        const ta = (t / 3) * Math.PI * 2 + 0.35;
        const lx = x + Math.cos(ta) * 0.46, lz = z + Math.sin(ta) * 0.46;
        B.cyl('iron', 0.036, 0.044, 1.82, 5, lx, by + 0.84, lz, Math.atan2(-Math.cos(ta), -Math.sin(ta)), 0.48, 0, 0.5);
      }
      B.cyl('iron', 0.03, 0.03, 0.46, 5, x, by + 1.38, z, 0, 0, 0, 0.5, null, false);
      B.cyl('iron', 0.34, 0.26, 0.36, 8, x, by + 0.90, z, 0, 0, 0, 0.5, [0.82, 0.84, 0.90], false);
      B.cyl('iron', 0.37, 0.37, 0.05, 8, x, by + 1.07, z, 0, 0, 0, 0.5, null, false);
      B.cyl('emberGlow', 0.28, 0.28, 0.04, 8, x, by + 1.05, z, 0, 0, 0, 0.5, [0.95, 0.72, 0.32], false);
      // Stacked camp firewood pile tucked beside bench 0
      const fx = x + 1.72, fz = z - 0.12;
      for (let l = 0; l < 3; l++) {
        const oy = l === 2 ? 0.22 : 0.10;
        const ox = l === 2 ? 0 : (l === 0 ? -0.12 : 0.12);
        B.cyl('timber', 0.095, 0.095, 0.78, 5, fx + ox, by + oy, fz, 0.25, Math.PI * 0.5, 0, 0.48, [0.90, 0.78, 0.66]);
      }
    } else {
      // Astral / Temporal floating resonance crystal framed by 3 gilded/iron resonance prongs
      B.cone('crystalGlow', 0.36, 1.35, 6, x, by + 0.92, z, 0.2, 0.5);
      const prMat = th.trimMat || 'gold';
      for (let t = 0; t < 3; t++) {
        const ta = (t / 3) * Math.PI * 2 + 0.2;
        B.cyl(prMat, 0.04, 0.075, 1.18, 5, x + Math.cos(ta) * 0.66, by + 0.62, z + Math.sin(ta) * 0.66, Math.atan2(-Math.cos(ta), -Math.sin(ta)), -0.18, 0, 0.5);
      }
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI * 0.5) + Math.PI * 0.25;
      const bx = x + Math.cos(a) * bRad, bz = z + Math.sin(a) * bRad;
      const byaw = Math.atan2(-Math.cos(a), -Math.sin(a));
      B.box(benchMat, 1.85, 0.18, 0.48, bx, by + 0.48, bz, byaw, 0, 0, 0.48, benchT, false);
      const sx = -Math.sin(a) * 0.68, sz = Math.cos(a) * 0.68;
      B.box(benchMat, 0.24, 0.42, 0.36, bx + sx, by + 0.21, bz + sz, byaw, 0, 0, 0.48, benchT);
      B.box(benchMat, 0.24, 0.42, 0.36, bx - sx, by + 0.21, bz - sz, byaw, 0, 0, 0.48, benchT);
    }
    if (game && game.addFlameGlowSprite && glowTex) {
      game.addFlameGlowSprite(x, by + 0.98, z, 2.35, glowTex, phase || 0.7);
    }
    if (obstacles) obstacles.push({ x, z, r: 1.25 });
  }

  function addDaisSteps(B, toW, faceYaw, matKey, tint, innerEdgeZ, outerRimZ, daisTopY, width) {
    // Two crisp, solid, zero-overlap stone risers grounded to y = -0.35 (never float, never Z-fight!)
    const w = width || 3.6;
    const z0a = innerEdgeZ - 0.14;
    const z0b = Math.max(innerEdgeZ + 0.94, outerRimZ + 0.08);
    const z1b = z0b + 0.96;
    const top0 = Math.max(0.46, daisTopY * 0.68);
    const top1 = daisTopY * 0.34;
    const h0 = top0 + 0.35;
    const h1 = top1 + 0.35;
    const [s0x, s0z] = toW(0, (z0a + z0b) * 0.5);
    const [s1x, s1z] = toW(0, (z0b + z1b) * 0.5);
    B.box(matKey, w, h0, z0b - z0a, s0x, top0 - h0 * 0.5, s0z, faceYaw, 0, 0, 0.36, tint);
    B.box(matKey, w + 0.24, h1, z1b - z0b, s1x, top1 - h1 * 0.5, s1z, faceYaw, 0, 0, 0.36, tint);
  }

  // Two open shells per stake, shared by the whole stockade. The buried bases
  // and both faces where the carved tip meets the log never reach the GPU.
  function palisadeKit(B, low, th, bayLength, rng) {
    const count = low ? 7 : 11, n = low ? 5 : 7;
    const radius = bayLength / (count * 1.92);
    const body = new T.CylinderGeometry(radius*.94,radius*1.04,1,n,1,true).toNonIndexed();
    const point = new T.ConeGeometry(radius*.94,1,n,1,true).toNonIndexed();
    const pos = body.attributes.position, tip = point.attributes.position;
    const [r,g,b] = th.wallTint || [1,1,1];

    return (x0,z0,dx,dz,angle,standard) => {
      for (let k = 0; k < count; k++) {
        const f = (k+.5)/count, x = x0+dx*f, z = z0+dz*f;
        const rise = Math.abs(k - (count-1)/2);
        const h = 2.57 + (rise===0 ? .49 : rise===1 ? .18 : 0) + (rng()-.5)*.27;
        const v = .75 + rng()*.42;
        const cut = .32 + .14*v;
        // Each log keeps its bark, with a lighter, freshly split heartwood tip.
        for (let j=0; j<pos.count; j++) pos.setY(j, pos.getY(j)>0 ? h*.5 : -h*.5);
        for (let j=0; j<tip.count; j++) {
          if (tip.getY(j)>0) tip.setXYZ(j,(v-.95)*radius,cut*.5,0);
          else tip.setY(j,-cut*.5);
        }
        point.computeVertexNormals();
        B.pushGeo('timber',body,x,h*.5,z,angle,0,0,[r*v,g*v*.96,b*v*.93],true,null,1);
        B.pushGeo('timber',point,x,h+cut*.5,z,angle,0,0,[r*v*2.04,g*v*1.72,b*v*1.43],false,null,1);
      }

      const K = skylineKit(B,x0+dx*.5,z0+dz*.5,angle);
      K.box('stoneDark',bayLength+.15,.56,1.15,0,.28,0,{uv:.42,t:th.baseTint,ao:1});
      // Brace the rails against a raking kingpost. The old lone strut leant
      // away from the wall, leaving its upper end unsupported.
      const rail = low ? .448 : .314;
      for (const h of [1.04,2.21]) {
        K.box('timber',bayLength+.12,.21,2*rail,0,h,0,{t:[.72,.62,.56]});
        const w = rail+.28-.09*(h-1);
        K.box('iron',.36,.17,.35,0,h,w);
        if (!low) K.box('gold',.103,.103,.06,0,h,w+.177,{rz:Math.PI/4});
      }
      K.beam('timber',[0,.34,rail+.35],[0,2.70,rail+.12],.30,.29,0);
      for (const side of [-1,1]) {
        K.beam('timber',[0,1.05,rail+.066],[2.47*side,2.21,rail+.066],.17,.18,0,[1.11,.98,.84]);
      }
      K.box('timber',bayLength+.20,.18,1.25,0,1.52,-1.08,{t:[.96,.92,.86]});
      K.box('timber',.23,1.48,.23,0,.74,-1.46,{ao:1});
      if (!low) for (const side of [-1,1]) {
        K.beam('timber',[0,.48,-1.46],[side*1.42,1.46,-1.46],.15,.15,0);
      }
      if (standard) {
        // The star over the wall echoes the command tent. Face it inward
        // above the footboard so the two gate banners still own the approach.
        K.box('timber',1.14,.093,.21,0,2.83,-rail);
        const [sx,sz] = K.at(0,-rail-.096);
        B.panel('banner',.86,1.12,.046,sx,2.24,sz,angle,0,0,th.bannerTint);
      }
    };
  }

  function addOutpostPavilion(B, obstacles, x, z, yaw, game, glowTex, theme) {
    const th = theme || {};
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => [x + lx * cosY + lz * sinY, z - lx * sinY + lz * cosY];
    const cMat = th.tentMat || 'canvasNavy';
    const dye = th.tentTint || [1,1,1];
    const lMat = th.lanternMat || 'windowGlow';
    const trim = th.trimMat || 'timber';
    const K = skylineKit(B, x, z, yaw);
    const low = isLowTier(game);

    // A single sheet per cut of cloth. Bake the folds, open-air shade and
    // brighter ridges into the existing material buckets during streaming.
    function cloth(mat, cols, rows, tint, fold) {
      const g = new T.PlaneGeometry(1, 1, cols, rows);
      const {position, uv} = g.attributes;
      const gain = [];
      for (let i = 0; i < position.count; i++) {
        const u = (i % (cols + 1)) / cols, v = Math.floor(i / (cols + 1)) / rows;
        const [a, b, c, s, t, light] = fold(u, v);
        position.setXYZ(i, a, b, c);
        uv.setXY(i, s, t);
        gain.push(light);
      }
      g.computeVertexNormals();
      const colors = B._bucket(mat).c;
      let start = colors.length;
      B.pushGeo(mat, g, x, 0, z, yaw, 0, 0, tint);
      // GeoBatcher unrolls the grid into triangles in index order.
      for (const idx of g.index.array) {
        const f = gain[idx];
        colors[start++] *= f; colors[start++] *= f; colors[start++] *= f;
      }
      g.dispose();
    }

    // Raised ends and a slack ridge. Each stitched width dips between two
    // points of tension, with the dyed fabric's gold selvage along the hem.
    const spans = low ? 3 : 5, bays = low ? 6 : 12;
    const ridge = v => 3.98 - 1.28 * v * (1-v);
    const roofY = (u,v) => (1-u)*ridge(v) + 1.84*u - .94*u*(1-u);
    const ripple = v => Math.sin(3*Math.PI*v)**2;
    const roofZ = (u,v) => -2.4 + (4.87 + .28*(1-u)) * v;
    const sail = th.snowCap ? [1,1,1] : [dye[0]*.93, dye[1]*1.37, dye[2]*1.56];
    for (const side of [-1,1]) {
      cloth(th.snowCap ? 'snow' : cMat, bays, spans+1, sail, (s,t) => {
        // Wind both panels upward, including single-sided snow.
        const v = side === 1 ? 1-s : s;
        const u = Math.min(1, t*(spans+1)/spans);
        const dip = ripple(v);
        const hem = t === 1;
        const y = roofY(u,v) - .09*dip*u - (hem ? .17 + .16*dip : 0);
        return [side*(2.42*u - (hem ? .055 : 0)), y, roofZ(u,v),
                v*2 + 1/6, hem ? .008 : .99 - .84*u, (hem ? .78 : 1.13) - .22*dip];
      });

      // Canvas walls stop behind the desk. The old solid box enclosed its ledger.
      cloth(cMat, bays*2/3, 2, dye, (s,t) => {
        const crease = Math.cos(6*Math.PI*s);
        const v = s*2/3;
        return [side*(2.42 - t*(.28-.044*crease)), 1.84 - 1.72*t - .09*ripple(v)*(1-t),
                roofZ(1,v) + s*t*(.54+.41*Math.sin(Math.PI*t)), 2*s, .97*(1-t), .54 + .20*t + .11*crease];
      });
      // Gather the two halves of the doorway into broad ties at waist height.
      cloth(cMat, spans*2, 4, sail, (s,t) => {
        const pinch = Math.sin(t*Math.PI);
        const crease = Math.cos(s*4*Math.PI);
        const a = (2.42-.28*t)*s + (1-s)*(.90*t + .89*pinch);
        const v = 2/3;
        const height = roofY(s,v) - .09*ripple(v)*s;
        return [side*a, .13*t + (1-t)*height, (1-t)*roofZ(s,v) + t*(1.30 + .50*pinch + .09*crease),
                s*.67, .98*(1-t), .85 + .21*crease - .13*pinch];
      });
      const tie = [side*1.81,1.33,1.44];
      K.beam('gold', [side*1.34,1.91,1.48], tie, .091,.10,0);
      K.beam('gold', tie, [side*2.28,.985,1.39], .091,.10,0);
      K.box('gold',.16,.16,.10,side*1.81,1.33,1.47,{rz:.785});
      for (const end of [-1,1]) {
        K.cyl(trim,.055,.077,1.86,6,side*2.16,.93,end*2.18,{ao:1});
        K.cyl('iron',.091,.091,.14,6,side*2.16,1.54,end*2.18);
      }
    }
    // Shade the recess behind the open drapes. The road and quest target stay clear.
    for (const v of [0,.5]) {
      cloth(cMat, spans*2, 1, dye, (s,t) => {
        const u = Math.abs(2*s-1);
        return [(2*s-1)*(2.42-.28*t), t ? .13 : roofY(u,v)-.09*ripple(v)*u,
                roofZ(u,v), s*1.5, .98*(1-t), v ? .59 : .62];
      });
    }
    K.box('timber',4.46,.16,3.86,0,.08,-.5,{ao:1});
    // A quartermaster's alcove behind the ledger. All of it stays within
    // the existing footprint and uses the fort's merged material batches.
    K.box(trim,2.5,.08,.08,0,2.12,.30);
    const [bx,bz] = toWorld(-.12,.36);
    B.panel('banner',.97,1.21,.035,bx,1.52,bz,yaw,0,0,th.bannerTint);
    K.box('timber',1.96,.08,.52,-.07,.79,.68);
    for (const side of [-1,1]) {
      K.box(trim,.12,.60,.4,side*.78-.07,.46,.68);
      K.cyl('gold',.044,.044,.16,5,side*1.23,2.12,.30,{rz:Math.PI*.5});
    }
    K.box('plaster',.85,.018,.36,-.16,.844,.70,{ry:.11,t:[1.02,.86,.61]});
    K.cyl('plaster',.048,.048,.59,6,.24,.88,.64,{rz:Math.PI*.5,ry:-.08,t:[1,.88,.71]});
    K.cyl('iron',.12,.16,.06,6,-.78,.86,.72);
    K.cyl('windowGlow',.081,.087,.24,6,-.78,1,.72);
    K.cyl('iron',.025,.14,.12,6,-.78,1.17,.72);
    K.box('banner',1.36,.018,.49,0,.174,1.18,{t:th.bannerTint});
    // A shallow scalloped valance follows the front seam of the flysheet.
    cloth(cMat,spans*2,1,sail,(s,t) => {
      const a = 2*s-1, u = Math.abs(a);
      return [2.42*a, roofY(u,1) - t*(.16+.08*Math.cos(a*Math.PI)**2),
              roofZ(u,1), s*1.5, .168*(1-t), .92];
    });
    // Suspended Ashenvale guidon, with a tapered skirt under the star.
    K.box(trim,.92,.08,.10,0,3.43,2.77);
    K.cyl(trim,.055,.068,.76,6,0,3.77,2.75);
    K.cyl('gold',.022,.109,.26,6,0,4.19,2.75);
    cloth('banner',4,3,th.bannerTint,(s,t) => {
      const h = Math.abs(2*s-1);
      return [.82*(s-.5), 3.43 - t*(1.14-.29*h), 2.81 + t*(.08-.09*h),
              s, 1-t, 1.22-.38*h];
    });
    // Hang a hooded lantern opposite the open ledger, on a real corner brace.
    K.box(trim,1.11,.091,.11,-1.79,1.84,2.18);
    K.beam(trim,[-2.16,1.23,2.18],[-1.65,1.84,2.18],.076,.075,0);
    K.box('iron',.044,.19,.044,-1.37,1.73,2.18);
    K.box('iron',.34,.062,.34,-1.37,1.24,2.18);
    const [lx,lz] = toWorld(-1.37,2.18);
    B.cone('iron',.295,.16,4,lx,1.68,lz,yaw+Math.PI*.25);
    B.panel(lMat,.30,.35,.30,lx,1.44,lz,yaw);
    game.addFlameGlowSprite?.(lx,1.39,lz,.52,glowTex,x*.1);
    // Lived-in command tent apron micro-props (within existing obstacle footprint)
    const [crx, crz] = toWorld(-1.38, 2.34);
    B.box('timber', 0.68, 0.58, 0.62, crx, 0.29, crz, yaw + 0.14, 0, 0, 0.5, [0.95, 0.86, 0.76]);
    B.box('iron', 0.71, 0.07, 0.65, crx, 0.48, crz, yaw + 0.14, 0, 0, 0.5, null, false);
    const [brx, brz] = toWorld(-1.96, 1.80);
    B.cyl('timber', 0.26, 0.23, 0.64, 7, brx, 0.32, brz, 0, 0, 0, 0.48);
    B.cyl('iron', 0.27, 0.27, 0.05, 7, brx, 0.48, brz, 0, 0, 0, 0.5, null, false);
    // Compact right-apron field dispatch table with scroll & glowing biome vial
    const [tbx, tbz] = toWorld(1.56, 1.98);
    B.box('timber', 0.88, 0.09, 0.56, tbx, 0.74, tbz, yaw - 0.12, 0, 0, 0.5, null, false);
    [[-0.34, -0.20], [0.34, -0.20], [-0.34, 0.20], [0.34, 0.20]].forEach(([dx, dz]) => {
      const [lgx, lgz] = toWorld(1.56 + dx, 1.98 + dz);
      B.box('timber', 0.08, 0.72, 0.08, lgx, 0.36, lgz, yaw - 0.12, 0, 0, 0.5);
    });
    // Open field ledger, brass spine, wax seal and a hooded reading lamp.
    B.box('timber', .52, .038, .37, tbx, .808, tbz, yaw, 0, 0, .5, [.52,.32,.22], false);
    for (const side of [-1,1]) {
      const [px,pz] = toWorld(1.56+side*.118,1.98);
      B.box('plaster', .226,.035,.334,px,.844,pz,yaw,0,-side*.056,.5,[1.12,1.02,.78],false);
    }
    B.box('gold',.014,.025,.37,tbx,.845,tbz,yaw,0,0,.5,null,false);
    const [sx,sz] = toWorld(1.72,2.07);
    B.cyl('banner',.035,.036,.012,8,sx,.873,sz,yaw,0,0,.5,[.95,.16,.1],false);
    const [lampX,lampZ] = toWorld(1.21,1.89);
    B.cyl('iron',.084,.102,.06,8,lampX,.82,lampZ,0,0,0,.5,null,false);
    B.cyl('windowGlow',.063,.072,.17,8,lampX,.93,lampZ,0,0,0,.5,null,false);
    B.cone('iron',.115,.104,8,lampX,1.065,lampZ,0,.5);
    game.addFlameGlowSprite?.(lampX,.91,lampZ,.26,glowTex,0);
    const [vlx, vlz] = toWorld(1.82, 2.04);
    B.cyl(th.fireMat || 'crystalGlow', 0.05, 0.085, 0.24, 6, vlx, 0.90, vlz, 0, 0, 0, 0.5, null, false);
    if (obstacles) obstacles.push({ x, z, r: 2.55 });
    return { x:tbx, z:tbz };
  }

  function addOutpostTower(B, obstacles, x, z, yaw, game, glowTex, low, theme) {
    const th = theme || {};
    const segs = low ? 6 : 8;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => [x + lx * cosY + lz * sinY, z - lx * sinY + lz * cosY];

    if (th.towerKind === 'stone' || th.towerKind === 'obsidian' || th.towerKind === 'citadel' || th.towerKind === 'aether') {
      // Fortified Stone / Obsidian / Aether / Chrono Watchtower Spire
      const r = 1.95, h = 5.4;
      const bodyMat = th.wallMat || 'stoneDark';
      const bodyT = th.wallTint || null;
      const trimMat = th.trimMat || 'iron';
      const glowMat = th.fireMat || 'emberGlow';
      B.cyl('stoneDark', r + 0.18, r + 0.42, 0.85, segs, x, 0.425, z, 0, 0, 0, 0.36, th.baseTint);
      B.cyl(bodyMat, r * 0.92, r, h, segs, x, h * 0.5, z, 0, 0, 0, 0.35, bodyT);
      B.cyl(trimMat, r + 0.25, r + 0.12, 0.36, segs, x, h + 0.1, z, 0, 0, 0, 0.4, null, false);
      // Glowing slit windows / conduit bands
      for (let k = 0; k < 4; k++) {
        const a = k * (Math.PI * 0.5) + yaw;
        B.panel(th.winMat || 'windowGlow', 0.42, 1.25, 0.18, x + Math.sin(a) * r, h * 0.68, z + Math.cos(a) * r, a, 0, 0);
      }
      if (th.towerKind === 'aether' || th.towerKind === 'citadel') {
        // Floating crystalline obelisk crown
        B.cyl(trimMat, r * 0.85, r * 0.95, 0.55, segs, x, h + 0.55, z, 0, 0, 0, 0.4, null, false);
        B.cone(glowMat, 0.72, 2.35, 6, x, h + 2.25, z, 0.3, 0.5);
        if (th.towerKind === 'citadel') B.cyl('gold', r + 0.15, r + 0.15, 0.22, segs, x, h * 0.5, z, 0, 0, 0, 0.5, null, false);
      } else if (th.towerKind === 'obsidian') {
        // Spiked iron fire cage atop volcanic tower
        for (let k = 0; k < 4; k++) {
          const a = k * (Math.PI * 0.5) + Math.PI * 0.25;
          B.cone('iron', 0.24, 1.35, 4, x + Math.cos(a) * (r - 0.1), h + 0.95, z + Math.sin(a) * (r - 0.1), a, 0.5);
        }
        B.cyl('emberGlow', 0.85, 0.65, 0.35, segs, x, h + 0.48, z, 0, 0, 0, 0.5, null, false);
      } else {
        // Gothic / Frostpeak pointed roof tower
        B.cone(th.roofMat || 'slate', r + 0.65, 2.85, segs, x, h + 1.65, z, 0, 0.42, th.roofTint);
        if (th.snowCap) B.cone('snow', r + 0.58, 2.55, segs, x, h + 1.85, z, 0, 0.4);
      }
      if (game && game.addFlameGlowSprite && glowTex) {
        game.addFlameGlowSprite(x, h + (th.towerKind === 'stone' ? 0.5 : 1.45), z, 2.2, glowTex, x * 0.05);
      }
      if (obstacles) obstacles.push({ x, z, r: r + 0.35 });
      return;
    }

    // Timber Frontier / Badlands Elevated Watchtower
    const deckY = 3.55, roofY = 5.45, half = 1.42;
    const legMat = th.towerKind === 'sandstone' ? 'stone' : 'timber';
    const legT = th.towerKind === 'sandstone' ? th.wallTint : null;
    [[-half, -half], [half, -half], [-half, half], [half, half]].forEach(([px, pz]) => {
      const [wx, wz] = toWorld(px, pz);
      B.cyl('stoneDark', 0.36, 0.46, 0.48, 6, wx, 0.24, wz, 0, 0, 0, 0.45, th.baseTint);
      B.cyl(legMat, 0.22, 0.26, roofY, segs, wx, roofY * 0.5, wz, 0, 0, 0, 0.45, legT);
    });
    if (!low) {
      [[-half, 0, 0], [half, 0, 0], [0, -half, Math.PI * 0.5], [0, half, Math.PI * 0.5]].forEach(([bx, bz, br]) => {
        const [wx, wz] = toWorld(bx, bz);
        B.box('timber', 0.16, 0.16, half * 2.1, wx, 1.75, wz, yaw + br, 0.55, 0, 0.45, null, false);
        B.box('timber', 0.16, 0.16, half * 2.1, wx, 1.75, wz, yaw + br, -0.55, 0, 0.45, null, false);
      });
    }
    B.box('timber', half * 2 + 0.72, 0.24, half * 2 + 0.72, x, deckY, z, yaw, 0, 0, 0.42, null, false);
    [[-half - 0.2, 0, 0], [half + 0.2, 0, 0], [0, -half - 0.2, Math.PI * 0.5], [0, half + 0.2, Math.PI * 0.5]].forEach(([rx, rz, rr]) => {
      const [wx, wz] = toWorld(rx, rz);
      B.box(legMat, 0.20, 0.92, half * 2 + 0.45, wx, deckY + 0.54, wz, yaw + rr, 0, 0, 0.45, legT, false);
    });
    const rMat = th.towerKind === 'sandstone' ? 'canvasCrimson' : (th.roofMat || 'shingleWarm');
    B.gableRoof(rMat, 'timber', half * 2 + 0.55, 1.45, half * 2 + 0.55, 0.48, x, roofY, z, yaw, 0.44);
    if (th.snowCap) B.gableRoof('snow', null, half * 2 + 0.65, 1.35, half * 2 + 0.65, 0.42, x, roofY + 0.16, z, yaw, 0.4);
    // Wooden ladder facing camp center (+Z)
    const [lx1, lz1] = toWorld(-0.42, half + 0.36), [lx2, lz2] = toWorld(0.42, half + 0.36);
    B.box('timber', 0.12, deckY + 0.3, 0.12, lx1, deckY * 0.5, lz1, yaw, -0.18, 0, 0.45);
    B.box('timber', 0.12, deckY + 0.3, 0.12, lx2, deckY * 0.5, lz2, yaw, -0.18, 0, 0.45);
    const rungN = low ? 4 : 6;
    for (let r = 0; r < rungN; r++) {
      const ry = 0.55 + r * ((deckY - 0.7) / rungN);
      const [rx, rz] = toWorld(0, half + 0.64 - r * (0.5 / rungN));
      B.box('timber', 0.88, 0.09, 0.11, rx, ry, rz, yaw, 0, 0, 0.45, null, false);
    }
    B.cyl('iron', 0.56, 0.34, 0.52, segs, x, deckY + 0.42, z, 0, 0, 0, 0.5, null, false);
    B.cyl(th.fireMat || 'emberGlow', 0.48, 0.42, 0.18, segs, x, deckY + 0.68, z, 0, 0, 0, 0.5, null, false);
    if (game && game.addFlameGlowSprite && glowTex) {
      game.addFlameGlowSprite(x, deckY + 1.05, z, 2.0, glowTex, x * 0.07);
    }
    if (obstacles) obstacles.push({ x, z, r: 2.0 });
  }

  // ---------------------------------------------------------------------------
  // 3b. One skyline per region. The outposts share a plan so the way in is always learned once; what stands
  //     over them is not shared. Each is built from the outpost's own materials into the same batches: no new
  //     draw calls, textures or lights. They stand outside the wall, clear of the road.
  // ---------------------------------------------------------------------------
  function skylineKit(B, x, z, yaw) {                         // work in a standing frame: u across, y up, w toward the camp
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, w) => [x + u * c + w * s, z - u * s + w * c];
    const K = {
      at,
      box(m, w, h, d, u, y, q, o = {}) { const [X, Z] = at(u, q); B.box(m, w, h, d, X, y, Z, yaw + (o.ry || 0), o.rx || 0, o.rz || 0, o.uv || .36, o.t || null, !!o.ao); },
      cyl(m, a, b, h, n, u, y, q, o = {}) { const [X, Z] = at(u, q); B.cyl(m, a, b, h, n, X, y, Z, yaw + (o.ry || 0), o.rx || 0, o.rz || 0, o.uv || .34, o.t || null, !!o.ao); },
      // a timber, trunk or girder from one point to another
      beam(m, p, q, r0, r1, n, t) {
        const [ax, az] = at(p[0], p[2]), [bx, bz] = at(q[0], q[2]), dx = bx - ax, dy = q[1] - p[1], dz = bz - az, L = Math.hypot(dx, dy, dz), ry = Math.atan2(dx, dz), rx = Math.acos(Math.max(-1, Math.min(1, dy / L)));
        if (n) {                                               // the grain runs along it
          const g = new T.CylinderGeometry(r1, r0, L * 1.05, n, 1, false), v = g.attributes.uv, k = Math.max(1, Math.round(r0 * 2.4)); for (let i = 0; i < v.count; i++) v.setXY(i, v.getY(i) * L * .16 + p[1] * .16, v.getX(i) * k);
          B.pushGeo(m, g, (ax + bx) / 2, (p[1] + q[1]) / 2, (az + bz) / 2, ry, rx, 0, t || null, false); g.dispose();
        }
        else B.box(m, r0, L * 1.02, r1, (ax + bx) / 2, (p[1] + q[1]) / 2, (az + bz) / 2, ry, rx, 0, .36, t || null, false);
      },
      limb(m, P, r0, r1, n, t) { for (let i = 0; i < P.length - 1; i++) { const f = i / (P.length - 1), g = (i + 1) / (P.length - 1); K.beam(m, P[i], P[i + 1], r0 + (r1 - r0) * f, r0 + (r1 - r0) * g, n, t); } },
      // stones laid round part of a circle that stands upright in the frame
      ring(m, u, y, q, R, a0, a1, n, thick, deep, o = {}) {
        const da = (a1 - a0) / n;
        for (let i = 0; i < n; i++) { const a = a0 + (i + .5) * da; K.box(m, thick, Math.abs(da) * (R + thick * .5) * 1.03, deep, u + Math.cos(a) * R, y + Math.sin(a) * R, q, { rz: a, t: o.t, uv: o.uv }); }
      }
    };
    return K;
  }
  const SKYLINES = {
    // two old trees lean together over the road; the arch between them has broken
    whisperwood(B, S) {
      const bark = [.62, .56, .46], moss = [.62, .86, .5];
      S.gates.slice(0, 2).forEach((g, gi) => {
        const K = skylineKit(B, g.x + Math.sin(g.yaw) * 1.6, g.z + Math.cos(g.yaw) * 1.6, g.yaw), h = gi ? .84 : 1, n = S.low ? 6 : 9;
        const L = [[-8.4, -.6, .4], [-8.1, 2.6, .2], [-7.1, 5.6, 0], [-5.2, 8.5, -.2], [-2.9, 10.7, -.1], [-.7, 11.9, .2]], Rr = [[8.8, -.6, -.3], [8.7, 3, -.2], [8.2, 6.6, .1], [6.9, 9.8, .3], [4.7, 12.6, .2], [2.6, 14.6, -.1]];
        const up = (P) => P.map((q) => [q[0], q[1] * h, q[2]]);
        K.limb('timber', up(L), 1.25, .42, n, bark); K.limb('timber', up(Rr), 1.45, .34, n, bark);
        for (const [a, b, r] of [[[-8.4, .5, .4], [-10.6, -.5, 1.9], .6], [[-8.3, .5, .4], [-9.4, -.5, -1.9], .55], [[8.8, .5, -.3], [11.2, -.5, .9], .7], [[8.7, .5, -.3], [9.6, -.5, -2.4], .55]]) K.beam('timber', a, b, r, r * .35, 6, bark);
        for (const [a, b, c, r] of [[[-6.4, 7, 0], [-8.8, 9.8, .8], [-9.4, 12, 1.4], .4], [[-4, 9.7, -.1], [-4.8, 12.6, -.9], [-3.9, 14.6, -1.4], .32], [[7.6, 8.2, .2], [10.2, 11, 1], [10.9, 13.6, 1.1], .42], [[5.6, 11.6, .2], [6.5, 14.4, -.9], [5.8, 16.6, -1.2], .3]]) K.limb('timber', up([a, b, c]), r, r * .28, 5, bark);
        // what is left of the arch: carved stone still held in the wood
        K.ring('stoneDark', 0, 5.4 * h, 0, 6.6, Math.PI * .60, Math.PI * .93, 6, .95, 1.25, { t: [.72, .84, .68] }); K.ring('stoneDark', 0, 5.4 * h, 0, 6.6, .22, Math.PI * .3, 4, .95, 1.25, { t: [.72, .84, .68] });
        K.box('stoneDark', .9, 1.5, 1.1, 5.2, .5, 2.7, { rz: .5, ry: .6, t: [.72, .84, .68] });
        // finer branches, bare: they were old before the wood grew up round them
        for (const [a, b, c] of [[[-9.4, 12, 1.4], [-10.8, 13.4, 1.2], [-11.3, 15.2, .7]], [[-9.1, 11, 1.1], [-8.1, 12.8, 1.9], [-8.3, 14.6, 2.3]], [[-3.9, 14.6, -1.4], [-2.6, 15.8, -1], [-2.2, 17.4, -1.3]], [[-4.6, 12.8, -1], [-6.2, 14.2, -1.6], [-6.5, 16, -1.5]], [[-.7, 11.9, .2], [.5, 12.1, .7], [1.4, 12.9, .9]], [[10.9, 13.6, 1.1], [12.5, 15, 1], [12.9, 16.9, .4]], [[10.4, 12, 1], [9.4, 13.7, 1.9], [9.7, 15.7, 2.2]], [[5.8, 16.6, -1.2], [6.9, 18, -1], [6.8, 19.6, -.6]], [[6.4, 14, -.8], [4.7, 15.6, -1.9], [4.3, 17.5, -2]], [[2.6, 14.6, -.1], [1.1, 15.1, -.5], [-.1, 14.6, -.8]], [[3.6, 13.8, 0], [2.7, 15.9, .8], [2.9, 17.8, .9]]]) K.limb('timber', up([a, b, c]), .19, .04, S.low ? 4 : 5, bark);
        for (const [u, y, l] of [[-4.6, 8.8, 2.4], [-2, 11, 3.1], [3.8, 13, 4.2], [6.2, 10.4, 2.6]]) for (const o of [-.22, .05, .3]) K.box('foliage', .07, l * (1 - Math.abs(o)), .05, u + o, y * h - l * (1 - Math.abs(o)) / 2, .1 + o * .6, { t: moss });
        for (const [u, r] of [[-8.4, 1.3], [8.8, 1.5]]) { const [X, Z] = K.at(u, 0); S.obs.push({ x: X, z: Z, r }); }
      });
    },
    // the way in to the dead: pointed arches one behind the other, each a little lower
    catacombs(B, S) {
      const g = S.gates[0]; if (!g) return; const cx = g.x - Math.sin(g.yaw) * S.R, cz = g.z - Math.cos(g.yaw) * S.R;
      // walk out along the road itself, which bends
      const path = []; let pa = Math.atan2(g.z - cz, g.x - cx); for (let d = 0; d <= 34; d += 2) { let b = null; for (let o = -.3; o <= .301; o += .02) { const X = cx + Math.cos(pa + o) * (S.R + d), Z = cz + Math.sin(pa + o) * (S.R + d), rd = S.wg.roadDist(X, Z) + Math.abs(o) * .5; if (!b || rd < b.rd) b = { x: X, z: Z, rd, a: pa + o }; } pa = b.a; path.push(b); }
      const bone = [.86, .8, .7], dk = [.7, .69, .8]; let made = 0;
      for (const i of [3, 7, 11, 5, 9, 14]) {
        if (made > 2) break; if (made && i < 11 && i !== 7) continue; const c = path[i], p0 = path[i - 1], p1 = path[i + 1], x = c.x, z = c.z, yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z), W = 7.1, K = skylineKit(B, x, z, yaw);
        if (c.rd > 3 || [-1, 1].some((e) => { const [X, Z] = K.at(e * W, 0); return S.wg.roadDist(X, Z) < 4; })) continue;
        const h = 11.6 - made * 1.7, spring = h * .5; made++;
        for (const e of [-1, 1]) {
          const gone = made === 2 && e > 0;
          K.box('stoneDark', 2.1, 1.1, 2.1, e * W, .5, 0, { t: dk, ao: 1 }); K.box('stoneDark', 1.35, spring, 1.4, e * W, spring / 2 + .6, 0, { t: dk, ao: 1 }); K.box('stone', 1.8, .4, 1.8, e * W, spring + .7, 0, { t: dk });
          // each side is an arc struck from beyond the middle, so the two meet in a point
          const R = W * 1.45, uc = -e * (R - W), am = Math.acos(Math.min(1, -uc * e / R)), n = gone ? 3 : 6, end = gone ? am * .5 : am;
          for (let k = 0; k < n; k++) { const a = (k + .5) / n * end, len = R * end / n * 1.06; K.box('stoneDark', 1.15, len, 1.2, uc + e * Math.cos(a) * R, spring + .8 + Math.sin(a) * R * .94, 0, { rz: e * a, t: dk }); if (k % 2 === 0) { const [X, Z] = K.at(uc + e * Math.cos(a) * (R - .72), .1); B.dome('plaster', .27, .9, 1.15, 1, 6, X, spring + .7 + Math.sin(a) * (R - .72) * .94, Z, yaw, 0, 0, bone, false); } }
          for (let k = 0; k < 3; k++) { const [X, Z] = K.at(e * W, .74); B.dome('plaster', .27, .9, 1.15, 1, 6, X, 1.7 + k * 1.15, Z, yaw, 0, 0, bone, false); }
          if (!gone) { K.box('stoneDark', .8, 2.2, .8, e * W, spring + 2, 0, { t: dk }); const [X, Z] = K.at(e * W, 0); B.cone('slate', .75, 2.1, 4, X, spring + 4.1, Z, yaw + .785, .4, dk); }
          const [ox, oz] = K.at(e * W, 0); S.obs.push({ x: ox, z: oz, r: 1.35 });
        }
      }
    },
    // a salvage crane that lost its footing, with its awning still tied on
    badlands(B, S) {
      const K = S.kit(), rust = [1.5, .72, .46], sun = [1.1, .82, .6];
      K.box('stone', 6.4, 1.2, 5, 0, .5, 0, { t: [1.16, .78, .56], ao: 1, ry: .1 });
      const A = [-1.7, 1, 1.5], C = [-1.7, 1, -1.5], T1 = [4.7, 16.4, .9], T2 = [4.7, 16.4, -.9], lerp = (p, q, f) => p.map((v, i) => v + (q[i] - v) * f);
      K.beam('timber', A, T1, .55, .5, 0, sun); K.beam('timber', C, T2, .55, .5, 0, sun);
      for (let i = 0; i < 6; i++) { const f = i / 6, g = (i + 1) / 6; K.beam('timber', lerp(A, T1, f), lerp(C, T2, g), .24, .22, 0, sun); if (i) K.beam('timber', lerp(A, T1, f), lerp(C, T2, f), .3, .28, 0, sun); }
      K.beam('timber', [-3.4, 1, 0], [1.9, 9.4, 0], .5, .45, 0, sun);
      K.beam('iron', [-5.8, 14.9, 0], [10.4, 17.9, 0], .5, .8, 0, rust); K.beam('iron', [4.7, 19.6, 0], [10.2, 17.8, 0], .12, .12, 0, rust); K.beam('iron', [4.7, 19.6, 0], [-5.6, 15, 0], .12, .12, 0, rust); K.beam('timber', [4.7, 16, 0], [4.8, 19.8, 0], .4, .35, 0, sun);
      K.box('iron', 2, 1.7, 1.8, -5.3, 14, 0, { rz: .18, t: rust });
      K.cyl('iron', .7, .7, .3, 10, 9.7, 17.2, 0, { rx: Math.PI / 2, t: rust }); K.beam('iron', [9.7, 16.6, 0], [9.2, 8.6, .4], .09, .09, 0); K.box('iron', 1.5, .3, .3, 9.2, 8.3, .4, { rz: .5, t: rust }); K.box('timber', 1.9, 1.3, 1.4, 9.1, 7.3, .4, { rz: .22, t: sun });
      // the torn awning, from the leaning leg down to the wall
      for (const [u, y, q, w, l, rx, rz] of [[1.2, 8.9, 3.6, 2.4, 6.6, .72, -.1], [3.5, 9.5, 3, 1.9, 5, .62, .08], [-1, 7.4, 3.2, 1.7, 4, .86, -.26]]) K.box('canvasCrimson', w, .07, l, u, y - 1.5, q, { rx, rz, t: [1.12, .88, .72] });
      const [X, Z] = K.at(0, 0); S.obs.push({ x: X, z: Z, r: 3.6 });
    },
    // a steep dark hall roof; the wind has piled the snow on one side of it
    frostpeak(B, S) {
      const K = S.kit(), wood = [.52, .5, .56], sl = [.2, .24, .34], W = 6, H = 16.4, D = 10.5, a = Math.atan2(W, H - 1.2), L = Math.hypot(W, H - 1.2);
      K.box('stoneDark', W * 2 + 1, 1.5, D + 1, 0, .6, 0, { t: [.8, .88, 1], ao: 1 });
      for (const e of [-1, 1]) K.box('slate', .5, L + 1.6, D + 1.6, e * W * .5, (H + 1.2) / 2 - .3, 0, { rz: e * a, t: sl, uv: .3 });
      K.box('timber', 3.4, 5.6, D - .6, 0, 3.6, 0, { t: wood }); K.box('timber', 6.2, 3.2, D - .7, 0, 2.6, 0, { t: wood }); K.box('timber', 1.6, 4.6, D - .5, 0, 8.4, 0, { t: wood });
      K.box('windowGlow', 1.5, 2.4, .2, 0, 3, D / 2 - .16, { uv: .4 }); K.box('windowGlow', .62, 1.4, .2, 0, 7.6, D / 2 - .16, { uv: .4 });
      for (const q of [-1, 1]) { const zq = q * (D / 2 + .75); K.beam('timber', [-W - .5, .5, zq], [.55, H + 1.5, zq], .7, .5, 0, wood); K.beam('timber', [W + .5, .5, zq], [-.55, H + 1.5, zq], .7, .5, 0, wood); K.beam('timber', [-2.5, 8.1, zq], [2.5, 8.1, zq], .34, .34, 0, wood); }
      K.box('timber', .5, .5, D + 3, 0, H + .5, 0, { t: wood });
      // loaded on the windward slope only, thicker toward the eave
      const off = .5; for (const [f, th, l, d] of [[.2, .62, .34, 1.7], [.47, .5, .3, 1.5], [.72, .36, .24, 1.0]]) { const y = 1.2 + (H - 1.2) * f, u = W * (1 - f) + off; K.box('snow', th, L * l, D + d, u, y + .25, .1 * f, { rz: a }); }
      K.box('snow', 2.6, 1.3, D + 1.2, W + 1.5, .5, .2, { rz: -.35 });
      const [X, Z] = K.at(0, 0); S.obs.push({ x: X, z: Z, r: 5 }); for (const q of [-3, 3]) { const [x, z] = K.at(0, q); S.obs.push({ x, z, r: 4.6 }); }
    },
    // a gate torn in two: the halves hang where they were left and no longer meet
    breach(B, S) {
      const K = S.kit(), dk = [.62, .66, .98], n = S.low ? 5 : 8;
      const half = (u, y, q, a0, a1, lean) => {
        const R = 6.6; K.ring('stoneDark', u, y, q, R, a0, a1, n, 1.7, 1.9, { t: dk }); K.ring('iron', u, y, q, R + 1, a0 + .06, a1 - .06, n, .3, 2.2, { t: [.9, .95, 1.4] }); K.ring('crystalGlow', u, y, q, R - .92, a0 + .12, a1 - .1, n, .13, .5);
        for (const a of [a0, a1]) { const [X, Z] = K.at(u + Math.cos(a) * R, q); B.cone('crystalGlow', .5, 1.9, 5, X, y + Math.sin(a) * R, Z, a * 3 + lean, .5); }
      };
      half(-1.5, 9.4, .9, Math.PI * .56, Math.PI * 1.36, 0); half(2.1, 12, -1.5, -Math.PI * .42, Math.PI * .4, 1);
      for (const [u, y, q, s, r] of [[-.4, 16.6, 0, 1.25, .5], [.9, 4.2, -.5, 1.5, 1.1], [-1.6, 2.1, .6, 1, .3], [2.6, 19.3, -1, .85, 1.7], [1.5, 7, .7, .6, 2.2], [5.6, 4.4, .4, 1.1, .8]]) K.box('stoneDark', s, s * 1.3, s * .9, u, y, q, { rz: r, rx: r * .6, ry: r, t: dk });
      K.cyl('stoneDark', 3.4, 4.4, .7, 7, 0, .2, 0, { t: dk, ao: 1 }); K.cyl('crystalGlow', 1.9, 1.9, .12, 7, 0, .58, 0);
      const [X, Z] = K.at(0, 0); S.obs.push({ x: X, z: Z, r: 4 });
    },
    // a furnace cut into black rock: mouths of different sizes under a shelf that keeps them dark above
    infernal(B, S) {
      const K = S.kit(), rock = [.5, .4, .4], soot = [.26, .23, .25];
      for (const [u, w, h, d, q, lean] of [[-5.6, 4.2, 7.4, 5, -.4, .07], [-1.5, 5, 10.4, 5.6, -.7, -.03], [3, 4.6, 8.6, 5.2, -.5, .05], [6.6, 3.2, 5.4, 4.4, -.2, -.09]]) K.box('stoneDark', w, h, d, u, h / 2 - .4, q, { rz: lean, ry: u * .03, t: rock, ao: 1 });
      K.box('stoneDark', 9.2, 1.6, 7.4, -2.2, 8.2, .9, { rz: .07, t: soot }); K.box('stoneDark', 6.4, 1.3, 6.6, 3.9, 6.4, .9, { rz: -.09, t: soot });
      const jaw = (u, y, w, h, q) => {
        K.box('emberGlow', w, h, .4, u, y, q); K.box('stoneDark', w * 1.5, .55, 1.3, u, y + h * .52, q + .3, { rz: .08 * Math.sign(u || 1), t: soot }); K.box('stoneDark', .5, h * 1.25, 1.1, u - w * .56, y, q + .25, { rz: .09, t: rock }); K.box('stoneDark', .55, h * 1.2, 1.2, u + w * .57, y, q + .25, { rz: -.12, t: rock });
        for (let i = 0; i < 3; i++) K.box('iron', .13, h * 1.1, .13, u + (i - 1) * w * .27, y, q + .32, { rz: (i - 1) * .04 });
      };
      jaw(-1.6, 3.4, 2.7, 3.4, 2.15); jaw(-5.7, 2.1, 1.5, 1.7, 2.1); jaw(3.2, 2.5, 1.9, 2.3, 2.1); jaw(4.7, 5, .8, .7, 2.05);
      for (const [u, y, h, r, lean, lit] of [[-3, 9, 8.6, 1.15, .06, 1], [1.4, 8.4, 6, .85, -.09, 0], [5, 7.4, 4, .7, .13, 0]]) { const x = u - Math.sin(lean) * h / 2; K.cyl('stoneDark', r * .72, r * 1.15, h, 7, x, y + h / 2, -1.2, { rz: lean, t: soot }); K.cyl('iron', r * .86, r * .8, .5, 7, u - Math.sin(lean) * h, y + h, -1.2, { rz: lean }); if (lit) K.cyl('emberGlow', r * .6, r * .6, .14, 7, u - Math.sin(lean) * h, y + h + .26, -1.2, { rz: lean }); }
      for (const q of [-4.6, 0, 4.6]) { const [X, Z] = K.at(q, -.4); S.obs.push({ x: X, z: Z, r: 3.4 }); }
    },
    // the great clock that stopped the realm, sunk behind the wall with a third of its face gone
    citadel(B, S) {
      const K = S.kit(), pale = [1.05, .98, .9], dk = [.72, .72, .84], R = 10.4, Y = 9.2, n = S.low ? 14 : 24, a0 = -.42, a1 = Math.PI * 1.36, tilt = .13;
      K.ring('stone', 0, Y, 0, R, a0, a1, n, 1.7, 1.6, { t: pale }); K.ring('gold', 0, Y, .1, R - 1.05, a0 + .03, a1 - .05, n, .3, 1.75); K.ring('gold', 0, Y, 0, R + .95, a0 + .1, a1 - .1, n, .22, 1.3);
      K.ring('iron', 0, Y, -.1, R * .56, a0 - .5, a1 + .4, S.low ? 10 : 16, .34, .5, { t: [1.3, 1.2, 1.2] });
      for (let i = 0; i < 12; i++) { const a = Math.PI / 2 - i * Math.PI / 6, b = a < a0 ? a + Math.PI * 2 : a; if (b > a1 - .05) continue; const big = i % 3 === 0; K.box(big ? 'crystalGlow' : 'gold', big ? 1.9 : 1.1, big ? .42 : .24, .4, Math.cos(a) * (R - 2.2), Y + Math.sin(a) * (R - 2.2), .5, { rz: a }); }
      for (const a of [.35, 1.62, 2.75, 3.75]) K.beam('iron', [Math.cos(a) * 1.2, Y + Math.sin(a) * 1.2, -.1], [Math.cos(a) * (R - .8), Y + Math.sin(a) * (R - .8), -.1], .34, .4, 0, [1.3, 1.2, 1.2]);
      const hand = (a, l, w) => { K.beam('gold', [-Math.cos(a) * 1.8, Y - Math.sin(a) * 1.8, .75], [Math.cos(a) * l, Y + Math.sin(a) * l, .75], w, .26, 0); K.box('gold', w * 2.1, w * 2.1, .26, Math.cos(a) * l * .74, Y + Math.sin(a) * l * .74, .75, { rz: a + .785 }); };
      hand(Math.PI / 2 - .16, 8.4, .42); hand(Math.PI * .86, 5.6, .55); K.cyl('gold', 1.25, 1.25, .9, 12, 0, Y, .5, { rx: Math.PI / 2 }); K.cyl('crystalGlow', .62, .62, 1, 10, 0, Y, .56, { rx: Math.PI / 2 });
      // the missing piece, where it fell
      K.ring('stone', 8.8, -5.2, 3.2, R, Math.PI * .43, Math.PI * .60, 4, 1.7, 1.6, { t: pale }); K.box('stone', 1.6, 2.2, 1.5, -7.8, .8, 2.4, { rz: .7, ry: .4, t: pale }); K.box('stone', 1.2, 1.5, 1.3, 3.2, .5, 3.4, { rz: .3, ry: 1, t: pale });
      for (const u of [-6.8, 6.8]) K.box('stoneDark', 4.2, 4.6, 3.6, u, 1.7, -.3, { t: dk, rz: u * .012, ao: 1 });
      for (const u of [-6.8, 0, 6.8]) { const [X, Z] = K.at(u, 0); S.obs.push({ x: X, z: Z, r: u ? 3 : 2.6 }); }
    }
  };
  function addOutpostSkyline(B, obs, z, S) {
    const make = SKYLINES[z.id]; if (!make) return; const wg = S.wg, [cx, cz] = z.center;
    // clear ground behind the wall, across from the way in, so it rises over the gate as the hero walks up
    let best = null, score = -1e9; const g0 = S.gates[0], back = g0 ? Math.atan2(cz - g0.z, cx - g0.x) : 0;
    for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, x = cx + Math.cos(a) * (S.R + 7.5), zz = cz + Math.sin(a) * (S.R + 7.5), road = wg.roadDist(x, zz); if (road < 12) continue; const off = Math.abs(Math.atan2(Math.sin(a - back), Math.cos(a - back))), sc = Math.min(20, road) * .12 - off * 1.6; if (sc > score) { score = sc; best = { x, z: zz }; } }
    S.kit = () => { if (!best) throw new Error('no room'); return skylineKit(B, best.x, best.z, Math.atan2(cx - best.x, cz - best.z)); };
    if (!best && !/whisperwood|catacombs/.test(z.id)) return; S.obs = obs; make(B, S); S.spot = best;
    (window.CR_SKYLINE = window.CR_SKYLINE || {})[z.id] = /whisperwood|catacombs/.test(z.id) ? g0 : best;
  }

  // ---------------------------------------------------------------------------
  // 4. Biome Outpost Theme Definitions (All 8 Zones — Shared Materials, Zero Extra VRAM!)
  // ---------------------------------------------------------------------------
  const OUTPOST_THEMES = {
    meadows: {
      wallKind: 'palisade', towerKind: 'timber', roofMat: 'shingleWarm',
      tentMat: 'canvasNavy', fireMat: 'emberGlow', lanternMat: 'windowGlow',
      baseTint: [0.88, 0.94, 0.84], bannerTint: null,
      lodge: { w: 5.4, d: 6.4, hBase: 1.2, hUpper: 2.0, roofH: 2.55, roofMat: 'shingleWarm', chimney: true }
    },
    whisperwood: {
      wallKind: 'palisade', towerKind: 'timber', roofMat: 'shingleWarm',
      tentMat: 'canvasNavy', tentTint: [0.84, 0.96, 0.88],
      fireMat: 'emberGlow', lanternMat: 'windowGlow',
      wallTint: [0.84, 0.92, 0.82], baseTint: [0.74, 0.88, 0.72], bannerTint: [0.82, 0.96, 0.88],
      lodge: { w: 5.4, d: 6.4, hBase: 1.2, hUpper: 2.0, roofH: 2.65, roofMat: 'slate', baseTint: [0.82, 0.90, 0.80], chimney: true }
    },
    catacombs: {
      wallKind: 'gothic', towerKind: 'stone', wallMat: 'stoneDark', roofMat: 'slate',
      trimMat: 'iron', tentMat: 'canvasNavy', tentTint: [0.92, 0.72, 1.05],
      fireMat: 'crystalGlow', lanternMat: 'crystalGlow', winMat: 'crystalGlow',
      useBlueGlow: true, wallTint: [0.78, 0.76, 0.88], baseTint: [0.68, 0.66, 0.78], bannerTint: [1.15, 0.72, 1.25],
      benchMat: 'stoneDark', benchTint: [0.78, 0.78, 0.86],
      lodge: { w: 5.6, d: 6.8, hBase: 1.5, hUpper: 2.1, roofH: 2.9, baseMat: 'stoneDark', upperMat: 'stone', baseTint: [0.76, 0.75, 0.86], upperTint: [0.72, 0.72, 0.82], roofMat: 'slate', winMat: 'windowGlow', spire: true, chimney: false }
    },
    badlands: {
      wallKind: 'sandstone', towerKind: 'sandstone', wallMat: 'stone', roofMat: 'canvasCrimson',
      trimMat: 'timber', tentMat: 'canvasCrimson', tentTint: [1.05, 0.94, 0.82],
      fireMat: 'emberGlow', lanternMat: 'windowGlow',
      wallTint: [1.18, 0.78, 0.56], baseTint: [0.96, 0.64, 0.44], bannerTint: [1.35, 0.68, 0.58],
      benchMat: 'stone', benchTint: [1.12, 0.78, 0.56],
      lodge: { w: 5.8, d: 6.4, hBase: 1.4, hUpper: 2.1, baseMat: 'stone', upperMat: 'stone', baseTint: [1.16, 0.76, 0.54], upperTint: [1.22, 0.86, 0.62], flatRoof: true, desertShade: true, chimney: false }
    },
    frostpeak: {
      wallKind: 'nordic', towerKind: 'timber', wallMat: 'stone', roofMat: 'slate', snowCap: true,
      trimMat: 'timber', tentMat: 'canvasNavy', tentTint: [0.92, 0.98, 1.06],
      fireMat: 'emberGlow', lanternMat: 'windowGlow',
      wallTint: [0.88, 0.94, 1.04], baseTint: [0.76, 0.84, 0.96], bannerTint: [0.92, 1.0, 1.1],
      lodge: { w: 5.6, d: 6.8, hBase: 1.4, hUpper: 2.0, roofH: 3.1, roofMat: 'slate', baseTint: [0.88, 0.94, 1.04], snowCap: true, chimney: true }
    },
    breach: {
      wallKind: 'aether', towerKind: 'aether', wallMat: 'stoneDark', roofMat: 'iron',
      trimMat: 'iron', tentMat: 'canvasNavy', tentTint: [0.74, 0.96, 1.15],
      fireMat: 'crystalGlow', lanternMat: 'crystalGlow', winMat: 'crystalGlow',
      useBlueGlow: true, wallTint: [0.66, 0.78, 1.02], baseTint: [0.54, 0.64, 0.86], bannerTint: [0.78, 1.1, 1.25],
      benchMat: 'iron',
      lodge: { w: 5.8, d: 6.6, hBase: 1.5, hUpper: 2.1, baseMat: 'stoneDark', upperMat: 'iron', baseTint: [0.66, 0.78, 1.0], winMat: 'crystalGlow', trimMat: 'iron', doorMat: 'iron', flatRoof: true, accentGlow: 'crystalGlow', chimney: false }
    },
    infernal: {
      wallKind: 'obsidian', towerKind: 'obsidian', wallMat: 'stoneDark', roofMat: 'iron',
      trimMat: 'iron', tentMat: 'canvasCrimson', tentTint: [0.92, 0.62, 0.56],
      fireMat: 'emberGlow', lanternMat: 'emberGlow', winMat: 'emberGlow',
      wallTint: [0.46, 0.36, 0.36], baseTint: [0.38, 0.28, 0.28], bannerTint: [1.38, 0.55, 0.46],
      benchMat: 'stoneDark', benchTint: [0.46, 0.36, 0.36],
      lodge: { w: 5.8, d: 6.8, hBase: 1.5, hUpper: 2.2, roofH: 2.6, baseMat: 'stoneDark', upperMat: 'stoneDark', baseTint: [0.44, 0.34, 0.34], upperTint: [0.52, 0.38, 0.36], roofMat: 'iron', trimMat: 'iron', doorMat: 'iron', winMat: 'emberGlow', chimney: true }
    },
    citadel: {
      wallKind: 'citadel', towerKind: 'citadel', wallMat: 'stone', roofMat: 'slate',
      trimMat: 'gold', tentMat: 'canvasNavy', tentTint: [0.96, 0.96, 1.08],
      fireMat: 'crystalGlow', lanternMat: 'windowGlow', winMat: 'windowGlow',
      useBlueGlow: true, wallTint: [1.14, 1.12, 1.16], baseTint: [0.78, 0.80, 0.92], bannerTint: [1.05, 1.02, 1.12],
      benchMat: 'stone', benchTint: [1.12, 1.10, 1.14],
      lodge: { w: 6.0, d: 7.0, hBase: 1.55, hUpper: 2.35, roofH: 3.0, baseMat: 'stone', upperMat: 'stone', baseTint: [1.12, 1.10, 1.16], upperTint: [1.16, 1.14, 1.20], roofMat: 'slate', trimMat: 'gold', winMat: 'windowGlow', spire: true, chimney: false }
    }
  };

  // ---------------------------------------------------------------------------
  // 4B. First-60-Seconds South Highway Dressing & Landmark Helpers (Phase B)
  // ---------------------------------------------------------------------------
  function sampleSouthRoad(wg, zTarget) {
    // Follow the actual curved South Highway segments from Ashenvale South Gate into Meadows
    if (wg && wg.segments && wg.segments.length) {
      let best = null, bestScore = 1e9;
      for (let i = 0; i < wg.segments.length; i++) {
        const s = wg.segments[i];
        const minZ = Math.min(s.az, s.bz), maxZ = Math.max(s.az, s.bz);
        if (zTarget < minZ - 0.5 || zTarget > maxZ + 0.5) continue;
        const dz = s.bz - s.az;
        if (Math.abs(dz) < 0.5) continue;
        const t = Math.max(0, Math.min(1, (zTarget - s.az) / dz));
        const x = s.ax + (s.bx - s.ax) * t;
        if (Math.abs(x) > 95) continue;
        const score = Math.abs(x - 12);
        if (score < bestScore) {
          bestScore = score;
          const vx = s.bx - s.ax, vz = s.bz - s.az;
          const len = Math.hypot(vx, vz) || 1;
          const sgn = vz >= 0 ? 1 : -1;
          const tx = (vx / len) * sgn, tz = (vz / len) * sgn;
          best = { x, z: zTarget, tx, tz, nx: tz, nz: -tx, ang: Math.atan2(tx, tz) };
        }
      }
      if (best) return best;
    }
    return { x: Math.max(0, (zTarget - 42) * 0.17), z: zTarget, tx: 0.16, tz: 0.987, nx: 0.987, nz: -0.16, ang: 0.16 };
  }

  function addMileMarker(B, obs, x, z, yaw) {
    const mossy = [0.90, 0.96, 0.86];
    B.box('stoneDark', 1.02, 0.34, 1.02, x, 0.17, z, yaw, 0, 0, 0.42, mossy);
    B.box('stone', 0.62, 1.48, 0.54, x, 1.02, z, yaw, 0, 0, 0.38, [0.98, 0.98, 0.92]);
    B.box('stoneDark', 0.74, 0.24, 0.66, x, 1.84, z, yaw, 0, 0, 0.42, mossy, false);
    B.dome('foliage', 0.32, 1.1, 0.42, 0.95, 6, x, 1.92, z, yaw + 0.5, 0, 0, [0.78, 0.98, 0.62], false);
    if (obs) obs.push({ x, z, r: 0.62 });
  }

  function addCrossroadsSignpost(B, obs, x, z, yaw) {
    // Weathered mossy stone collar + rustic oak signpost with 3 angled directional arrow boards
    B.cyl('stoneDark', 0.48, 0.64, 0.36, 7, x, 0.18, z, 0.2, 0, 0, 0.45, [0.88, 0.94, 0.84]);
    B.box('timber', 0.24, 3.05, 0.24, x, 1.525, z, yaw, 0.03, -0.02, 0.48, [0.94, 0.86, 0.76]);
    B.cone('timber', 0.20, 0.26, 4, x, 3.16, z, yaw + Math.PI * 0.25, 0.5, [0.86, 0.76, 0.64]);
    const boards = [
      { y: 2.58, ang: yaw + 0.42, len: 1.42, side: 1, tint: [1.08, 0.96, 0.80] },  // Meadows / South
      { y: 2.18, ang: yaw - 0.95, len: 1.32, side: -1, tint: [1.00, 0.88, 0.72] }, // Old Windmill / West
      { y: 1.82, ang: yaw + 2.65, len: 1.18, side: 1, tint: [0.95, 0.86, 0.74] }   // Ashenvale Bastion / North
    ];
    boards.forEach((bd) => {
      const dx = Math.cos(bd.ang) * (bd.len * 0.42) * bd.side;
      const dz = -Math.sin(bd.ang) * (bd.len * 0.42) * bd.side;
      B.box('timber', bd.len, 0.28, 0.08, x + dx, bd.y, z + dz, bd.ang, 0, 0, 0.52, bd.tint, false);
      const tx = Math.cos(bd.ang) * (bd.len * 0.92) * bd.side;
      const tz = -Math.sin(bd.ang) * (bd.len * 0.92) * bd.side;
      B.box('timber', 0.22, 0.22, 0.08, x + tx, bd.y, z + tz, bd.ang, 0, Math.PI * 0.25, 0.52, bd.tint, false);
      B.box('iron', 0.28, 0.07, 0.28, x, bd.y, z, yaw, 0, 0, 0.5, null, false);
    });
    if (obs) obs.push({ x, z, r: 0.55 });
  }

  function addOldWindmillRuins(B, obs, cx, cz, yaw, game, glowTex, mats, low, addPool) {
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
    const towerSegs = low ? 8 : 12;
    const warmStone = [1.04, 1.00, 0.90];
    const mossyStone = [0.88, 0.95, 0.82];

    // 1. Stepped octagonal foundation plinth + tapered weathered stone tower
    B.cyl('stoneDark', 4.05, 4.45, 0.52, towerSegs, cx, 0.26, cz, yaw, 0, 0, 0.36, mossyStone);
    B.cyl('stone', 3.48, 3.85, 2.35, towerSegs, cx, 1.62, cz, yaw, 0, 0, 0.34, warmStone);
    B.cyl('stone', 2.48, 3.48, 5.15, towerSegs, cx, 5.20, cz, yaw, 0, 0, 0.34, warmStone, false);
    // 4 stone base buttresses gripping the tower
    for (let i = 0; i < 4; i++) {
      const ba = yaw + (i * Math.PI * 0.5) + Math.PI * 0.25;
      const bx = cx + Math.sin(ba) * 3.55, bz = cz + Math.cos(ba) * 3.55;
      B.box('stoneDark', 0.95, 2.45, 1.15, bx, 1.22, bz, ba, 0.14, 0, 0.38, mossyStone);
    }
    // Timber gallery rings & horizontal reinforcement collar
    B.cyl('timber', 3.04, 3.08, 0.26, towerSegs, cx, 4.65, cz, yaw, 0, 0, 0.44, [0.88, 0.78, 0.66], false);
    B.cyl('timber', 2.74, 2.66, 0.34, towerSegs, cx, 7.62, cz, yaw, 0, 0, 0.44, [0.84, 0.72, 0.60], false);

    // 2. Arched timber doorway facing the footpath (+Z local) + warm hanging lantern
    const [dx, dz] = toW(0, 3.52);
    const [stx, stz] = toW(0, 4.18);
    B.box('stoneDark', 2.15, 0.34, 1.25, stx, 0.17, stz, yaw, 0, 0, 0.42, mossyStone);
    B.box('stoneDark', 2.05, 2.55, 0.55, dx, 1.38, dz, yaw, 0, 0, 0.42, mossyStone);
    B.box('timber', 1.42, 2.18, 0.26, dx + sinY * 0.18, 1.22, dz + cosY * 0.18, yaw, 0, 0, 0.46, [0.84, 0.70, 0.54]);
    B.box('iron', 1.35, 0.11, 0.30, dx + sinY * 0.22, 1.72, dz + cosY * 0.22, yaw, 0, 0, 0.5, null, false);
    B.box('iron', 1.35, 0.11, 0.30, dx + sinY * 0.22, 0.78, dz + cosY * 0.22, yaw, 0, 0, 0.5, null, false);
    if (!low) {
      // Recess the door inside individually keyed stone blocks.
      for (let j=0;j<7;j++) {
        const [x,z]=toW((j-3)*.196,3.85);
        B.box('timber',.183,2.05,.085,x,1.31,z,yaw,0,0,.44,[.65+.055*(j%3),.51,.36]);
      }
      for (let j=0;j<9;j++) {
        const arc=(j-4)*.335;
        const [x,z]=toW(Math.sin(arc)*.89,3.74);
        B.box('stone',.28,.34,.45,x,2.26+Math.cos(arc)*.83,z,yaw,0,-arc,.43,[.84,.82,.74],false);
      }
      for (const h of [.8,1.84]) {
        const [x,z]=toW(0,3.935);
        B.box('iron',1.34,.075,.05,x,h,z,yaw);
        for (const offset of [-.57,.57]) {
          const [u,v]=toW(offset,3.98);
          B.box('gold',.067,.067,.055,u,h,v,yaw);
        }
      }
    }
    // Warm doorway lantern & pool
    const [lx, lz] = toW(1.22, 3.85);
    B.box('iron', 0.42, 0.10, 0.12, lx, 2.58, lz, yaw, 0, 0, 0.5, null, false);
    B.panel('windowGlow', 0.28, 0.38, 0.28, lx, 2.34, lz, yaw, 0, 0);
    B.cone('iron',.27,.18,4,lx,2.67,lz,yaw+Math.PI*.25);
    B.cyl('iron',.23,.19,.069,4,lx,2.122,lz,yaw+Math.PI*.25);
    B.cyl('gold',.072,.035,.104,6,lx,2.042,lz);
    const [knobX,knobZ] = toW(.42,3.96);
    B.box('iron',.14,.27,.045,knobX,1.32,knobZ,yaw);
    B.cyl('gold',.058,.072,.11,8,knobX+.065*sinY,1.32,knobZ+.065*cosY,yaw,Math.PI*.5);
    if (addPool) addPool(stx + sinY * 0.6, stz + cosY * 0.6, 5.2, [1.0, 0.62, 0.22], 0.08);

    // 3. Warm glowing mill windows (flanking sides)
    [[2.75, 4.9, 1.1, yaw + Math.PI * 0.38], [-2.75, 4.9, 1.1, yaw - Math.PI * 0.38], [0, 3.6, -2.95, yaw + Math.PI]].forEach(([wx, wy, wz, wyaw]) => {
      const [px, pz] = toW(wx, wz);
      B.panel('windowGlow', 0.72, 1.05, 0.18, px, wy, pz, wyaw, 0, 0);
      B.box('timber', 0.92, 0.16, 0.24, px, wy - 0.56, pz, wyaw, 0, 0, 0.45, null, false);
      B.box('timber', 0.92, 0.16, 0.24, px, wy + 0.56, pz, wyaw, 0, 0, 0.45, null, false);
    });

    // 4. Weathered conical cedar-shingle cap + jagged exposed broken rafters (authentic ruin silhouette)
    B.cone('shingleWarm', 3.05, 2.75, towerSegs, cx - sinY * 0.12, 9.02, cz - cosY * 0.12, yaw + 0.3, 0.44, [0.64, 0.81, 0.8]);
    if (!low) {
      // Overlapping rows give the roof a scalloped edge in silhouette.
      for (let j=0;j<7;j++) {
        const radius=3.1-j*.41;
        B.cyl('shingleWarm',radius-.46,radius+.07,.40,towerSegs,
          cx-sinY*.12,7.82+j*.371,cz-cosY*.12,yaw+.3,0,0,.38,[.59+.065*(j%2),.72,.66],false);
      }
    }
    B.cone('iron', 0.22, 0.65, 5, cx - sinY * 0.12, 10.55, cz - cosY * 0.12, 0, 0.5);
    // Exposed crooked rafters poking out from the windward broken roof eaves
    for (let r = 0; r < 4; r++) {
      const ra = yaw - 1.1 + r * 0.42;
      const rx = cx + Math.sin(ra) * 2.45, rz = cz + Math.cos(ra) * 2.45;
      B.box('timber', 0.18, 0.18, 2.2 + (r % 2) * 0.55, rx, 7.95 + (r % 2) * 0.22, rz, ra, -0.58, 0.08 * (r - 1.5), 0.46, [0.76, 0.62, 0.48], false);
    }

    // 5. Grounded storytelling clutter: leaning cracked millstone, grain crates, low mossy stone wall arc, golden hay mound
    const [msx, msz] = toW(3.35, 2.25);
    B.cyl('stoneDark', 1.12, 1.12, 0.36, 10, msx, 1.06, msz, yaw + 0.65, Math.PI * 0.44, 0, 0.42, mossyStone);
    const [cr1x, cr1z] = toW(-2.35, 3.45);
    // Framed grain crates with diagonal battens on both exposed faces.
    for (const [x,y,z,s,a] of [[cr1x,.41,cr1z,1,yaw+.32],[cr1x+.12,1.14,cr1z-.065,.78,yaw-.22]]) {
      B.box('timber',.89*s,.82*s,.83*s,x,y,z,a,0,0,.48,[.74,.65,.58]);
      for (const h of [-.35,.35]) B.box('timber',.94*s,.095*s,.89*s,x,y+h*s,z,a);
      for (const angle of [a,a+Math.PI*.5]) {
        const cx=x+Math.sin(angle)*.451*s, cz=z+Math.cos(angle)*.451*s;
        B.box('timber',.96*s,.085*s,.052*s,cx,y,cz,angle,0,.65,.5,[1.24,1.12,.98]);
        for (const side of [-.38,.38]) {
          B.box('timber',.085*s,.77*s,.066*s,cx+Math.cos(angle)*side*s,y,cz-Math.sin(angle)*side*s,angle);
        }
      }
    }
    const [hayX, hayZ] = toW(-4.15, 0.85);
    // Bound sheaves beside the mill, with staggered straw ends.
    for (let j = 0; j < (low ? 2 : 5); j++) {
      const a = j * 2.4, x = hayX + Math.cos(a) * 0.62, z = hayZ + Math.sin(a) * 0.55;
      const h = 0.9 + 0.28 * Math.sin(a);
      B.cyl('timber', 0.29, 0.45, h, 9, x, h / 2, z, a, 0.09, 0, 1.4, [1.65, 1.36, 0.65]);
      B.cyl('timber', 0.38, 0.39, 0.065, 9, x, h * 0.56, z, a, 0.09, 0, 0.6, [0.4, 0.32, 0.21], false);
    }
    if (!low) {
      // Gallery struts and rails follow the taper of the stone tower.
      for (let j = 0; j < 16; j++) {
        const a = yaw + j * Math.PI / 8, dx = Math.sin(a), dz = Math.cos(a);
        B.box('timber', 0.13, 1.18, 0.14, cx + dx * 3.47, 5.18, cz + dz * 3.47, a);
        B.box('timber', 0.16, 1.02, 0.14, cx + dx * 3.32, 4.25, cz + dz * 3.32, a, 0.57);
      }
      B.cyl('timber', 3.53, 3.55, 0.13, 16, cx, 4.62, cz, yaw);
      for (let j = 0; j < 16; j++) {
        const a = yaw + (j + 0.5) * Math.PI / 8;
        B.box('timber', 1.4, 0.11, 0.14, cx + Math.sin(a) * 3.4, 5.67, cz + Math.cos(a) * 3.4, a);
      }
    }
    // Low mossy broken garden wall curving behind the west side
    for (let w = 0; w < 3; w++) {
      const wa = yaw + 1.85 + w * 0.52;
      const wx = cx + Math.sin(wa) * 5.65, wz = cz + Math.cos(wa) * 5.65;
      B.box('stone', 0.68, 0.92 + (w === 1 ? 0.28 : 0), 2.25, wx, 0.48, wz, wa + Math.PI * 0.5, 0, 0, 0.38, mossyStone);
    }
    if (obs) obs.push({ x: cx, z: cz, r: 4.15 });

    // 6. Animated Turning 4-Blade Timber & Latticed-Linen Windmill Sails (1 tiny child group!)
    const hubPos = toW(0, low ? 2.86 : 3.52);
    const sailMount = new T.Group();
    sailMount.position.set(hubPos[0] - B.ox, 6.28, hubPos[1] - B.oz);
    sailMount.rotation.y = yaw;
    const sailSpin = new T.Group();
    sailSpin.rotation.z = 0.38;
    const SB = new GeoBatcher(mats, 0, 0);
    // Heavy oak axle hub & iron collar
    SB.cyl('timber', 0.42, 0.48, 1.05, 8, 0, 0, 0.22, 0, Math.PI * 0.5, 0, 0.45, [0.85, 0.72, 0.56], false);
    SB.cyl('iron', 0.46, 0.46, 0.22, 8, 0, 0, 0.58, 0, Math.PI * 0.5, 0, 0.5, null, false);
    // 4 weathered sail spars + framed cream-linen lattice sails (1 slightly shorter/tattered for ruin charm!)
    const sailLens = [4.9, 4.9, 3.85, 4.9];
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5;
      const ca = Math.cos(a), sa = Math.sin(a);
      const len = sailLens[i];
      // Main wooden spar arm
      SB.box('timber', 0.22, len, 0.18, -sa * (len * 0.5), ca * (len * 0.5), 0.56, 0, 0, a, 0.48, [0.86, 0.72, 0.54], false);
      // Framed linen/lattice sail panel offset to the trailing side of each spar
      const pLen = len - 1.15;
      const pMid = 1.05 + pLen * 0.5;
      const ox = -sa * pMid + ca * 0.62;
      const oy = ca * pMid + sa * 0.62;
      if (low) SB.box('plaster',1.12,pLen,.06,ox,oy,.52,0,0,a,.34,[1.08,1,.84],false);
      else {
        // Sewn linen under tension. Billow between spars and fray the broken sail.
        const sail=new T.PlaneGeometry(1.12,pLen,6,12), pos=sail.attributes.position;
        for (let j=0;j<pos.count;j++) {
          const u=j%7/6,v=Math.floor(j/7)/12;
          const fray=i===2 && v===0 ? ((j*13)%5)*.126 : 0;
          pos.setY(j,pos.getY(j)-fray);
          pos.setZ(j,-.105*Math.sin(u*Math.PI)*Math.sin(v*Math.PI)+.015*Math.sin(18*v+u*5));
        }
        sail.computeVertexNormals();
        SB.pushGeo('plaster',sail,ox,oy,.51,0,0,a,[.93,.82,.63],false);
        const index=sail.index.array;
        for (let j=0;j<index.length;j+=3) {
          const first=index[j]; index[j]=index[j+2]; index[j+2]=first;
        }
        sail.computeVertexNormals();
        SB.pushGeo('plaster',sail,ox,oy,.505,0,0,a,[.86,.78,.6],false);
        sail.dispose();
      }
      // Cross wooden batten ribs along the sail
      if (!low) {
        const ribs = i === 2 ? 4 : 6;
        for (const edge of [0.39, 0.79, 1.16]) {
          SB.box('timber', 0.044, pLen, 0.065, -sa * pMid + ca * edge, ca * pMid + sa * edge, 0.57, 0, 0, a, 0.48, [0.81, 0.66, 0.52], false);
        }
        for (let rb = 0; rb < ribs; rb++) {
          const rf = 1.35 + (rb / Math.max(1, ribs - 1)) * (pLen - 0.55);
          SB.box('timber', 1.24, 0.10, 0.12, -sa * rf + ca * 0.58, ca * rf + sa * 0.58, 0.57, 0, 0, a, 0.5, [0.82, 0.68, 0.52], false);
        }
      }
    }
    const sailGrp = SB.buildGroup('windmill_sails_mesh');
    sailSpin.add(sailGrp);
    sailMount.add(sailSpin);
    return { sailMount, sailSpin };
  }

  function addFungalFairyRing(B, obs, cx, cz, low, addPool) {
    const rng = makeRng(0xFA1279);
    // 1. Enchanted deep emerald-teal fairy pool rimmed by mossy river stones
    B.cyl('fairyPool', 2.45, 2.55, 0.05, low ? 10 : 14, cx, 0.03, cz, 0, 0, 0, 0.35, [0.92, 1.0, 1.0], false);
    const rockN = low ? 7 : 11;
    for (let i = 0; i < rockN; i++) {
      const a = (i / rockN) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const rr = 2.65 + rng() * 1.45;
      const rx = cx + Math.cos(a) * rr, rz = cz + Math.sin(a) * rr;
      const rs = 0.42 + rng() * 0.46;
      B.dome(i % 2 ? 'stoneDark' : 'stone', rs, 1.25, 0.55 + rng() * 0.25, 0.95, 6, rx, 0.02, rz, a, 0, 0, [0.72, 0.86, 0.74], true);
      if (rs > 0.72 && obs) obs.push({ x: rx, z: rz, r: rs * 0.8 });
    }
    // 2. Sculpted Bioluminescent Spotted Indigo-Violet Fairy Mushrooms in 3 organic clusters around the pool
    const mushN = low ? 10 : 16;
    const capTints = [[.81,.91,.92],[.8,.94,.79],[1,.78,.64]];
    for (let i = 0; i < mushN; i++) {
      // Cluster naturally around 3 arcs (leaving a small welcoming entry gap facing the highway!)
      const cluster = i % 3;
      const baseA = [0.65, 2.65, 4.65][cluster];
      const a = baseA + (rng() - 0.5) * 1.25;
      const rr = 2.65 + rng() * 2.15;
      const mx = cx + Math.cos(a) * rr, mz = cz + Math.sin(a) * rr;
      const tall = (i < 5) ? (1.15 + rng() * 0.72) : (0.50 + rng() * 0.55);
      const capR = tall * (0.48 + rng() * 0.20);
      const leanX = (rng() - 0.5) * 0.22, leanZ = (rng() - 0.5) * 0.22;
      // The top of the leaning stem and the cap share a pivot.
      const seg = low ? 7 : 12;
      const stem = new T.LatheGeometry([[.32,0],[.21,.28],[.14,.73],[.22,.94]]
        .map(([r,y])=>new T.Vector2(r*capR,y*tall)),seg);
      B.pushGeo('stone',stem,mx,-.04,mz,a,leanX,leanZ,[.74,.83,.65]);
      stem.dispose();
      const offset = new T.Vector3(0,tall*.86,0).applyEuler(new T.Euler(leanX,a,leanZ,'YXZ'));
      const cap = new T.LatheGeometry([[0,.04],[.36,-.07],[.86,-.14],[1,-.10],[.91,.12],[.55,.36],[0,.46]]
        .map(([r,y])=>new T.Vector2(r*capR,y*capR)),seg);
      const p = cap.attributes.position;
      for (let j=0; j<p.count; j++) {
        const x=p.getX(j), z=p.getZ(j);
        p.setXYZ(j,x*1.08,p.getY(j)+.08*x*Math.sin(5*z+a),z*.93);
      }
      cap.computeVertexNormals();
      B.pushGeo('ringCap',cap,mx+offset.x,offset.y-.04,mz+offset.z,a,leanX,leanZ,capTints[i%3],false);
      cap.dispose();
    }
    // 3. Day+Night Bioluminescent Fairy Light Pools (negative phase = visible by day, vivid at night!)
    if (addPool) {
      addPool(cx, cz, 6.2, [0.32, 0.62, 1.0], 0.085, -1.2);
      addPool(cx - 2.3, cz + 1.6, 4.6, [0.62, 0.42, 1.0], 0.09, -2.4);
      addPool(cx + 2.4, cz - 1.5, 4.6, [0.28, 0.88, 1.0], 0.09, -3.6);
    }
  }

  function addWaysideStoneArch(B, obs, cx, cz, roadAng, game, glowTex, addPool, low) {
    // Twin weathered ashlar piers spanning the highway between the twin lakes (clear 9.6m passage!)
    const cosY = Math.cos(roadAng), sinY = Math.sin(roadAng);
    const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
    const mossy = [0.88, 0.94, 0.84];
    const halfSpan = 5.65;
    [-1, 1].forEach((side) => {
      const [px, pz] = toW(side * halfSpan, 0);
      B.box('stoneDark', 2.45, 0.68, 2.45, px, 0.34, pz, roadAng, 0, 0, 0.38, mossy);
      B.box('stone', 1.92, 5.15, 1.92, px, 2.95, pz, roadAng, 0, 0, 0.34, [0.98, 0.97, 0.90]);
      B.box('stoneDark', 2.28, 0.36, 2.28, px, 5.62, pz, roadAng, 0, 0, 0.38, mossy, false);
      B.box('stone', 1.35, 0.85, 1.35, px, 6.18, pz, roadAng, 0, 0, 0.38, mossy, false);
      if (obs) obs.push({ x: px, z: pz, r: 1.35 });
      // Warm hanging pier lantern facing the road
      const [lx, lz] = toW(side * (halfSpan - 1.32), 0);
      B.box('iron', 0.82, 0.12, 0.14, lx + cosY * side * 0.25, 4.12, lz - sinY * side * 0.25, roadAng, 0, 0, 0.5, null, false);
      B.panel('windowGlow', 0.36, 0.48, 0.36, lx, 3.76, lz, roadAng, 0, 0);
      B.cone('iron', 0.34, 0.24, 4, lx, 4.10, lz, roadAng + Math.PI * 0.25, 0.5);
      if (game && game.addFlameGlowSprite && glowTex) game.addFlameGlowSprite(lx, 3.76, lz, 1.45, glowTex, side > 0 ? 1.1 : 2.9);
      if (addPool) addPool(lx, lz, 5.6, [1.0, 0.62, 0.22], 0.08);
    });
    // Overhead mossy stone arch beam & carved keystone + weathered broken crown stones
    B.box('stone', halfSpan * 2 + 0.6, 1.18, 1.56, cx, 5.72, cz, roadAng, 0, 0, 0.34, [0.96, 0.96, 0.88], false);
    B.box('stoneDark', halfSpan * 2 + 1.1, 0.28, 1.82, cx, 6.42, cz, roadAng, 0, 0, 0.38, mossy, false);
    B.box('stoneDark', 1.15, 1.48, 1.88, cx, 5.82, cz, roadAng, 0, 0, 0.38, mossy, false);
    // Decorative corbel brackets under the arch ends
    [-1, 1].forEach((side) => {
      const [bx, bz] = toW(side * (halfSpan - 1.35), 0);
      B.box('stoneDark', 1.15, 0.92, 1.24, bx, 4.85, bz, roadAng, 0, side * 0.38, 0.4, mossy, false);
    });
    if (!low) {
      [-3.1, -1.6, 1.9, 3.3].forEach((ox, k) => {
        const [mx, mz] = toW(ox, 0);
        B.box('stone', 0.85, 0.55 + (k % 2) * 0.25, 0.92, mx, 6.78, mz, roadAng, 0, 0, 0.38, mossy, false);
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Prototype Mixins: Ashenvale Bastion, All 8 Biome Outposts & Lazy Streaming
  // ---------------------------------------------------------------------------
  Object.assign(GP, {
    buildAshenvaleBastion() {
      // Synchronous callers exhaust the same generator without yielding.
      for (const _ of this.bastionStages()) { /* build all parts now */ }
    },
    *bastionStages() {
      if (this._bastionBuilt || !this.scene) return;
      this._bastionBuilt = true;
      const low = isLowTier(this);
      const mats = buildSharedMaterials(this);
      const glowTex = this._warmFlameTex || (this._warmFlameTex = this.createGlowSpriteTex('rgba(255, 225, 130, 0.95)', 'rgba(255, 105, 25, 0.42)'));
      const cyanTex = this._cyanGlowTex || (this._cyanGlowTex = this.createGlowSpriteTex('#b8fff7', 'rgba(32,216,196,0.45)'));
      if (!this.worldObstacles) this.worldObstacles = [];
      if (!this.worldProps) this.worldProps = [];

      const B = new GeoBatcher(mats, 0, 10);
      const obs = this.worldObstacles;
      const pools = [];
      const addPool = (x, z, r, col, y) => pools.push({ x, z, r, col, y: y || 0.08, phase: pools.length * 0.43 });
      const WARM_AMBER = [1.0, 0.62, 0.22];
      const FIRE_ORANGE = [1.0, 0.48, 0.14];
      const ARCANE_CYAN = [0.22, 0.94, 0.96];

      // ---- A. Fortress Perimeter Walls & 4 Slate-Roofed Corner Watchtowers ----
      const XW = 23.5, ZN = -9.5, ZS = 30.5;
      addCornerWatchtower(B, obs, -XW, ZN, { low });
      addCornerWatchtower(B, obs, XW, ZN, { low });
      addCornerWatchtower(B, obs, -XW, ZS, { low });
      addCornerWatchtower(B, obs, XW, ZS, { low });

      addBastionGatehouse(B, obs, 0, ZN, 6.6, Math.PI, { towerW: 3.4, towerH: 6.4, clearH: 4.2 });
      addStoneCurtainWall(B, obs, -XW + 2.4, ZN, -5.0, ZN, { height: 4.6, inwardSign: -1, low });
      addStoneCurtainWall(B, obs, 5.0, ZN, XW - 2.4, ZN, { height: 4.6, inwardSign: -1, low });
      addStoneCurtainWall(B, obs, -XW, ZN + 2.4, -XW, ZS - 2.4, { height: 4.6, inwardSign: 1, low });
      addStoneCurtainWall(B, obs, XW, ZS - 2.4, XW, ZN + 2.4, { height: 4.6, inwardSign: 1, low });

      // Grand South Gatehouse + Camera-Friendly Stepped-Low South Parapet
      addBastionGatehouse(B, obs, 0, ZS, 7.6, 0, { towerW: 3.8, towerH: 7.0, clearH: 4.4 });
      addStoneCurtainWall(B, obs, -XW + 2.4, ZS, -5.7, ZS, { height: 2.55, thick: 1.55, inwardSign: 1, low });
      addStoneCurtainWall(B, obs, 5.7, ZS, XW - 2.4, ZS, { height: 2.55, thick: 1.55, inwardSign: 1, low });

      // Six cast braziers share the existing stone, metal and coal batches.
      // Match the original footprints, flame anchors and obstacle radii.
      for (const [x,z,s,phase] of [
        [-5.6,ZS+3.2,1.18,.5],[5.6,ZS+3.2,1.18,2.1],
        [-4.6,ZN-2.6,1.05,1.2],[4.6,ZN-2.6,1.05,3],
        [-5.2,2.8,1.05,.4],[5.2,2.8,1.05,1.9]
      ]) {
        const tier = (key,rt,rb,y,h) => B.cyl(key,rt*s,rb*s,h*s,10,x,(y+h*.5)*s,z);
        tier('stoneDark',.46,.53,0,.14);
        tier('stone',.30,.43,.14,.27);
        tier('iron',.25,.36,.41,.095);
        tier('gold',.23,.24,.505,.045);
        tier('iron',.116,.20,.55,1.01);
        tier('gold',.19,.15,1.56,.066);
        tier('iron',.24,.15,1.626,.144);
        tier('iron',.47,.195,1.77,.28);
        tier('gold',.49,.48,2.05,.05);
        tier('emberGlow',.398,.46,2.10,.039);
        obs.push({x,z,r:.45*s});
        this.addFlameGlowSprite(x,2.22*s,z,1.45*s,glowTex,phase);
      }
      // Warm ground light pools under South & North Gatehouse braziers + inner portal braziers
      addPool(-5.6, ZS + 3.2, 5.4, FIRE_ORANGE);
      addPool(5.6, ZS + 3.2, 5.4, FIRE_ORANGE);
      addPool(-4.6, ZN - 2.6, 4.8, FIRE_ORANGE);
      addPool(4.6, ZN - 2.6, 4.8, FIRE_ORANGE);
      addPool(-5.2, 2.8, 4.8, WARM_AMBER);
      addPool(5.2, 2.8, 4.8, WARM_AMBER);
      // Radiant cyan pool bathing the stepped Astral Portal dais
      addPool(0, 0, 8.6, ARCANE_CYAN, 0.34);

      yield 'walls';
      // ---- B. Stepped Astral Portal Dais (0, 0) ----
      const daisSegs = low ? 8 : 12;
      // only the bed under the flagstones: the steps, gate and crystal stands are one model (prop_rift_gate.glb)
      B.cyl('stoneDark', 4.30, 4.42, 0.16, daisSegs, 0, 0.09, 0, Math.PI / 8, 0, 0, 0.36);
      B.cyl('stoneDark', 3.42, 3.46, 0.14, daisSegs, 0, 0.20, 0, Math.PI / 8, 0, 0, 0.36);
      obs.push({ x: -2.25, z: 0, r: 0.72 }, { x: 2.25, z: 0, r: 0.72 });       // the gate's two piers

      // ---- C. West Blacksmith Quarter & East Cleric Sanctuary ----
      addMedievalLodge(B, obs, -17.0, 7.6, Math.PI * 0.5, { w: 6.2, d: 7.4, roofMat: 'slate', forge: true, chimney: true, low });
      if (this.addFlameGlowSprite) this.addFlameGlowSprite(-11.8, 1.75, 9.1, 1.85, glowTex, 0.9);
      addPool(-11.4, 8.6, 6.2, FIRE_ORANGE); // Blacksmith forge hearth warm light spill
      addMedievalLodge(B, obs, -17.0, 21.8, Math.PI * 0.5, { w: 5.6, d: 6.8, hUpper: 2.0, roofH: 2.5, roofMat: 'slate', chimney: true, low });
      addPool(-13.2, 21.8, 4.4, WARM_AMBER); // SW Guild workshop doorway spill

      addMedievalLodge(B, obs, 17.0, 7.6, -Math.PI * 0.5, { w: 6.4, d: 8.0, hBase: 1.65, hUpper: 2.55, roofH: 3.1, roofMat: 'slate', spire: true, chimney: false, low });
      addPool(12.2, 7.6, 5.0, WARM_AMBER); // Cleric Sanctuary warm stained-window spill
      addMedievalLodge(B, obs, 17.0, 22.8, -Math.PI * 0.5, { w: 5.6, d: 6.6, hUpper: 2.0, roofH: 2.45, roofMat: 'slate', chimney: true, low });
      addPool(13.2, 22.8, 4.4, WARM_AMBER);

      // Glowing Healing Crystal Fountain + Herb Planter Beds
      const fx = 13.0, fz = 13.0;
      addPool(fx, fz, 5.8, ARCANE_CYAN);
      B.cyl('stoneDark', 1.68, 1.84, 0.46, 8, fx, 0.23, fz, Math.PI / 8, 0, 0, 0.4);
      B.cyl('crystalGlow', 1.38, 1.38, 0.14, 8, fx, 0.42, fz, Math.PI / 8, 0, 0, 0.5, [0.75, 0.95, 1.0], false);
      B.cone('crystalGlow', 0.44, 1.65, 6, fx, 1.25, fz, 0.2, 0.5);
      B.cone('crystalGlow', 0.26, 1.05, 5, fx + 0.42, 0.92, fz + 0.24, 0.8, 0.5);
      B.cone('crystalGlow', 0.24, 0.96, 5, fx - 0.38, 0.88, fz - 0.22, -0.5, 0.5);
      if (this.addFlameGlowSprite) this.addFlameGlowSprite(fx, 1.55, fz, 2.25, cyanTex, 1.4);
      obs.push({ x: fx, z: fz, r: 1.85 });

      [[13.4, 16.5], [13.4, 18.8]].forEach(([hx, hz]) => {
        B.box('timber', 2.45, 0.44, 1.28, hx, 0.22, hz, 0, 0, 0, 0.48);
        B.box('foliage', 2.18, 0.28, 1.02, hx, 0.48, hz, 0, 0, 0, 0.5, [0.95, 1.08, 0.88], false);
        if (!low) {
          for (let g = -2; g <= 2; g++) B.cone('foliage', 0.24, 0.42, 5, hx + g * 0.42, 0.72, hz + (g % 2) * 0.18, g, 0.5, [0.85, 1.15, 0.8]);
        }
        obs.push({ x: hx, z: hz, r: 1.15 });
      });

      yield 'quarters';
      // ---- D. Stocked Market Stalls, Cleric Sanctuary, Scholar Desk, Promenade & Lanterns ----
      addMarketStall(B, obs, -11.2, 15.2, Math.PI * 0.42, 'canvasNavy', { kind: 'apothecary', game: this, glowTex, low });
      addMarketStall(B, obs, -10.4, 24.4, Math.PI * 0.68, 'canvasCrimson', { kind: 'provisions', game: this, glowTex, low });
      addMarketStall(B, obs, 10.4, 24.4, -Math.PI * 0.68, 'canvasCrimson', { kind: 'armory', game: this, glowTex, low });
      addPool(-10.2, 16.4, 3.8, WARM_AMBER);
      addPool(-9.5, 25.4, 3.8, WARM_AMBER);
      addPool(9.5, 25.4, 3.8, WARM_AMBER);

      // Cleric Sanctuary Forecourt: Twin Gilded Sun-Braziers + Illuminated Prayer Lectern
      [[11.4, 5.2], [11.4, 10.0]].forEach(([bx, bz], idx) => {
        B.cyl('stoneDark', 0.42, 0.50, 0.24, 8, bx, 0.12, bz, 0, 0, 0, 0.4);
        B.cyl('stone', 0.24, 0.30, 0.78, 8, bx, 0.62, bz, 0, 0, 0, 0.4);
        B.cyl('gold', 0.46, 0.24, 0.30, 8, bx, 1.14, bz, 0, 0, 0, 0.5, null, false);
        B.dome('emberGlow', 0.28, 1.0, 0.85, 1.0, 7, bx, 1.24, bz, 0, 0, 0, [1.18, 0.96, 0.68], false);
        if (this.addFlameGlowSprite) this.addFlameGlowSprite(bx, 1.48, bz, 1.35, glowTex, 0.6 + idx * 1.9);
        addPool(bx, bz, 3.8, WARM_AMBER);
        obs.push({ x: bx, z: bz, r: 0.55 });
      });
      // Illuminated Prayer Lectern facing west toward High Cleric Seraphina
      {
        const lx = 11.6, lz = 7.6, lyaw = -Math.PI * 0.5;
        B.box('stoneDark', 0.78, 0.16, 0.78, lx, 0.08, lz, lyaw, 0, 0, 0.45);
        B.cyl('timber', 0.16, 0.22, 0.96, 6, lx, 0.60, lz, lyaw, 0, 0, 0.48);
        B.box('gold', 0.72, 0.08, 0.52, lx, 1.12, lz, lyaw, 0.32, 0, 0.5, null, false);
        B.box('plaster', 0.54, 0.04, 0.38, lx - 0.02, 1.18, lz, lyaw, 0.32, 0, 0.5, [1.06, 1.02, 0.92], false);
        B.box('canvasCrimson', 0.06, 0.05, 0.40, lx - 0.02, 1.19, lz, lyaw, 0.32, 0, 0.5, null, false);
        B.cyl('windowGlow', 0.045, 0.05, 0.24, 6, lx + 0.08, 1.28, lz - 0.30, 0, 0, 0, 0.5, null, false);
        obs.push({ x: lx, z: lz, r: 0.55 });
      }

      // Lorekeeper Aldous's Scholar Desk (Stacked Tomes, Map Scroll & Warm Candle)
      {
        const dx = -7.6, dz = 13.6, dyaw = 2.45;
        const cD = Math.cos(dyaw), sD = Math.sin(dyaw);
        const toD = (lx, lz) => [dx + lx * cD + lz * sD, dz - lx * sD + lz * cD];
        B.box('timber', 1.85, 0.12, 0.92, dx, 0.86, dz, dyaw, 0, 0, 0.48, [0.95, 0.84, 0.72], false);
        [[-0.78, -0.34], [0.78, -0.34], [-0.78, 0.34], [0.78, 0.34]].forEach(([px, pz]) => {
          const [wx, wz] = toD(px, pz);
          B.box('timber', 0.12, 0.82, 0.12, wx, 0.41, wz, dyaw, 0, 0, 0.48);
        });
        B.box('plaster', 0.62, 0.03, 0.46, dx, 0.935, dz, dyaw + 0.08, 0, 0, 0.5, [1.06, 1.0, 0.88], false);
        const [t1x, t1z] = toD(-0.56, -0.06);
        B.box('canvasNavy', 0.34, 0.09, 0.26, t1x, 0.965, t1z, dyaw + 0.12, 0, 0, 0.5, null, false);
        B.box('canvasCrimson', 0.32, 0.09, 0.24, t1x, 1.055, t1z, dyaw - 0.18, 0, 0, 0.5, null, false);
        B.box('gold', 0.28, 0.07, 0.22, t1x, 1.135, t1z, dyaw + 0.05, 0, 0, 0.5, null, false);
        const [cdx, cdz] = toD(0.58, -0.14);
        B.cyl('gold', 0.11, 0.13, 0.05, 6, cdx, 0.945, cdz, 0, 0, 0, 0.5, null, false);
        B.cyl('windowGlow', 0.05, 0.055, 0.24, 6, cdx, 1.09, cdz, 0, 0, 0, 0.5, null, false);
        if (this.addFlameGlowSprite) this.addFlameGlowSprite(cdx, 1.24, cdz, 0.72, glowTex, 2.7);
        addPool(dx, dz, 3.4, WARM_AMBER);
        obs.push({ x: dx, z: dz, r: 0.95 });
      }

      // South Promenade Oak Courtyard Benches & Carved Stone Flower Urns
      [[-6.2, 25.0, Math.PI * 0.5], [6.2, 25.0, -Math.PI * 0.5]].forEach(([bx, bz, byaw]) => {
        const cB = Math.cos(byaw), sB = Math.sin(byaw);
        const toB = (lx, lz) => [bx + lx * cB + lz * sB, bz - lx * sB + lz * cB];
        for (const v of [-.18,0,.18]) {
          const [sx,sz] = toB(0,v);
          B.box('timber',2.06,.083,.166,sx,.48,sz,byaw);
        }
        for (const y of [.71,.91]) {
          const [sx,sz] = toB(0,-.22-(y-.71)*.18);
          B.box('timber',2.04,.17,.07,sx,y,sz,byaw,-.18);
        }
        for (const side of [-.86,.86]) {
          for (const v of [-.19,.19]) {
            const [x,z] = toB(side,v);
            B.cyl('iron',.045,.076,.465,6,x,.232,z);
            B.cyl('iron',.037,.045,.19,6,x,.615,z);
          }
          const [x,z] = toB(side,-.01);
          B.box('timber',.12,.064,.53,x,.716,z,byaw);
          B.box('iron',.116,.079,.54,x,.409,z,byaw);
          const [px,pz] = toB(side,-.28);
          B.box('iron',.067,.64,.074,px,.735,pz,byaw,-.16);
          B.cyl('gold',.033,.067,.08,6,px-.05*sB,1.07,pz-.05*cB);
        }
        obs.push({ x: bx, z: bz, r: 0.95 });
      });
      [[-4.4, 26.8], [4.4, 26.8]].forEach(([ux, uz]) => {
        B.cyl('stoneDark', 0.42, 0.48, 0.24, 8, ux, 0.12, uz, 0, 0, 0, 0.42);
        B.cyl('stone', 0.52, 0.34, 0.56, 8, ux, 0.50, uz, 0, 0, 0, 0.42);
        B.cyl('stoneDark', 0.56, 0.56, 0.08, 8, ux, 0.80, uz, 0, 0, 0, 0.45, null, false);
        // Tapered leaves and small clusters of flowers spilling over the rim.
        B.cyl('gold',.53,.51,.032,10,ux,.735,uz);
        B.cyl('timber',.49,.48,.042,10,ux,.848,uz);
        for (let j=0; j<(low ? 8 : 17); j++) {
          const a = j*2.4, r = .12+.13*(j%3);
          const x = ux+Math.sin(a)*r, z = uz+Math.cos(a)*r;
          B.dome('foliage',.18,.76,1.12,1.44,5,x,.87,z,a,-.32,0,
            j%2 ? [.36,.62,.48] : [.62,.81,.48],false);
          if (j%3 !== 2) {
            B.dome('plaster',.082,1.23,.85,1,5,x,1.042,z,a,0,0,
              j%2 ? [1.57,.56,.38] : [1.82,1.42,.63],false);
          }
        }
        obs.push({ x: ux, z: uz, r: 0.58 });
      });

      const nx = 7.3, nz = 15.4, nyaw = -0.35;
      B.box('timber', 0.18, 2.35, 0.18, nx - 0.92 * Math.cos(nyaw), 1.175, nz + 0.92 * Math.sin(nyaw), nyaw, 0, 0, 0.45);
      B.box('timber', 0.18, 2.35, 0.18, nx + 0.92 * Math.cos(nyaw), 1.175, nz - 0.92 * Math.sin(nyaw), nyaw, 0, 0, 0.45);
      B.panel('notice', 1.78, 1.28, 0.16, nx, 1.56, nz, nyaw, 0, 0);
      B.gableRoof('shingleWarm', 'timber', 0.85, 0.42, 2.25, 0.12, nx, 2.26, nz, nyaw + Math.PI * 0.5, 0.5);
      obs.push({ x: nx, z: nz, r: 1.05 });

      addStreetLantern(B, this, -6.2, 21.0, glowTex, 0.3, 0);
      addStreetLantern(B, this, 6.2, 21.0, glowTex, 1.8, Math.PI);
      addStreetLantern(B, this, -6.4, 4.2, glowTex, 3.1, 0);
      addStreetLantern(B, this, 6.4, 4.2, glowTex, 4.4, Math.PI);
      addPool(-5.5, 21.0, 5.4, WARM_AMBER);
      addPool(5.5, 21.0, 5.4, WARM_AMBER);
      addPool(-5.7, 4.2, 5.0, WARM_AMBER);
      addPool(5.7, 4.2, 5.0, WARM_AMBER);

      yield 'market';
      const grp = B.buildGroup('ashenvale_bastion_arch');
      if (!low) {
        const contact=bastionFootings(B);
        if (contact) grp.add(contact);
      }
      const poolMesh = buildLightPoolMesh(this, 0, 10, pools);
      if (poolMesh) grp.add(poolMesh);
      // Rising chimney smoke, fireflies, rhythmic forging anvil sparks & hearth embers (1 single GPU draw call!)
      const atmoPts = buildAtmoPoints(this, 0, 10, [
        [-19.1, 8.2, 9.7],  // Blacksmith Forge Lodge chimney
        [-18.8, 7.6, 23.8], // SW Guild Workshop chimney
        [18.8, 7.4, 20.8]   // SE Apothecary chimney
      ], [
        [13.4, 1.0, 17.6, 3.2], // East Herb Beds fireflies
        [-12.5, 1.2, 16.0, 3.5], // West courtyard fireflies
        [18.0, 1.5, -14.0, 6.0], // Outer north-east pines
        [-18.0, 1.5, 34.0, 6.0]  // Outer south-west pines
      ], low, null, [
        [-10.95, 1.08, 6.36, 1.25, 'anvil', [1.0, 0.84, 0.34]], // Kaelen's Sculpted Anvil sparks
        [-11.85, 1.58, 9.09, 0.44, 'ember', [1.0, 0.54, 0.16]], // Blacksmith Hearth embers
        [11.40, 1.44, 5.20, 0.24, 'ember', [1.0, 0.78, 0.32]],  // North Cleric Sun-Brazier
        [11.40, 1.44, 10.00, 0.24, 'ember', [1.0, 0.78, 0.32]]  // South Cleric Sun-Brazier
      ]);
      if (atmoPts) grp.add(atmoPts);
      this.scene.add(grp);
      this.worldProps.push(grp);
      this._bastionGroup = grp;
      yield 'bastion';
      this.buildSouthHighwayLandmarks(glowTex, cyanTex);
    },

    // Phase B: Crisp South Highway Curbs, Lanterns, Mile-Markers, Old Windmill Ruins, Fungal Fairy Ring & Lakeside Arch
    buildSouthHighwayLandmarks(glowTex, cyanTex) {
      if (this._southHwyBuilt || !this.scene) return;
      this._southHwyBuilt = true;
      const low = isLowTier(this);
      const mats = buildSharedMaterials(this);
      const wg = this.worldGen || (window.ChronoWorld && window.ChronoWorld.sharedWorld());
      if (!this.worldObstacles) this.worldObstacles = [];
      if (!this.worldProps) this.worldProps = [];
      const obs = this.worldObstacles;
      const WARM_AMBER = [1.0, 0.62, 0.22];

      // Soft circular amber halo for enclosed glass lanterns (avoids tall open-bonfire tongue sticking below glass!)
      const lanternTex = this._lanternHaloTex || (this._lanternHaloTex = this.createGlowSpriteTex('rgba(255, 224, 138, 0.78)', 'rgba(255, 148, 42, 0.0)'));
      // ---- Group 1: Near South Highway (z=34..106) + Old Windmill Ruins (-24, 66) + Fungal Fairy Ring (26, 71) ----
      const B1 = new GeoBatcher(mats, 0, 66);
      const pools1 = [];
      const addPool1 = (x, z, r, col, y, phase) => {
        const hy = wg ? wg.terrainHeight(x, z) : 0;
        pools1.push({ x, z, r, col, y: hy + (y || 0.08), phase: phase !== undefined ? phase : (pools1.length * 0.41 + 0.2) });
      };

      // A. Segmented mossy stone road curbs flanking the King's South Highway leaving the South Gate
      const curbStep = low ? 4.4 : 3.4;
      const curbLen = low ? 3.0 : 2.5;
      const curbRng = makeRng(0xC0BB1E);
      let idx = 0;
      for (let z = 35.5; z <= 105.0; z += curbStep, idx++) {
        const r = sampleSouthRoad(wg, z);
        // Widen slightly around Lyra's Prologue skirmish zone (z=58..78) so combat stays wide open
        const proWide = (z >= 57 && z <= 79) ? 2.4 : 0.0;
        const off = 5.35 + proWide;
        [-1, 1].forEach((side) => {
          // Leave clean opening on West shoulder where dirt footpath branches to the Old Windmill Ruins
          if (side < 0 && z >= 47.5 && z <= 57.5) return;
          // Natural weathered gaps so curbs feel hand-placed and organic
          if ((idx + (side > 0 ? 2 : 0)) % 5 === 3) return;
          const cx = r.x + r.nx * side * off;
          const cz = r.z + r.nz * side * off;
          const hVar = 0.36 + curbRng() * 0.14;
          B1.box('stone', 0.62, hVar, curbLen, cx, hVar * 0.5, cz, r.ang + (curbRng() - 0.5) * 0.06, 0, 0, 0.22, [0.92, 0.96, 0.87]);
          if (!low && curbRng() < 0.35) {
            const ox = cx + r.nx * side * 0.68, oz = cz + r.nz * side * 0.68;
            B1.dome('stoneDark', 0.36 + curbRng() * 0.22, 1.2, 0.52, 0.95, 5, ox, 0.02, oz, r.ang, 0, 0, [0.80, 0.90, 0.78], true);
          }
        });
      }

      // B. Gate Approach Mile-Markers + Wooden Crossroads Signpost
      const r40 = sampleSouthRoad(wg, 40.5);
      addMileMarker(B1, obs, r40.x - r40.nx * 6.2, r40.z - r40.nz * 6.2, r40.ang + 0.12);
      addMileMarker(B1, obs, r40.x + r40.nx * 6.2, r40.z + r40.nz * 6.2, r40.ang - 0.14);
      const r84 = sampleSouthRoad(wg, 84.0);
      addMileMarker(B1, obs, r84.x - r84.nx * 6.6, r84.z - r84.nz * 6.6, r84.ang + 0.18);

      const rSign = sampleSouthRoad(wg, 49.5);
      addCrossroadsSignpost(B1, obs, rSign.x - rSign.nx * 5.8, rSign.z - rSign.nz * 5.8, rSign.ang + 0.25);

      // C. Roadside Timber Lantern Posts + Warm Ground Pools (keeping Prologue lane z=56..83 clear!)
      [[43, 1], [55, -1], [86, 1], [103, -1]].forEach(([lz, side], k) => {
        const r = sampleSouthRoad(wg, lz);
        const lx = r.x + r.nx * side * 6.25, lzW = r.z + r.nz * side * 6.25;
        const armYaw = side < 0 ? r.ang : (r.ang + Math.PI);
        addStreetLantern(B1, this, lx, lzW, lanternTex, 0.6 + k * 1.4, armYaw);
        addPool1(lx - r.nx * side * 0.85, lzW - r.nz * side * 0.85, 5.4, WARM_AMBER);
        obs.push({ x: lx, z: lzW, r: 0.45 });
      });

      // D. Landmark #1: Old Windmill Ruins (-24, 66) + Slowly Rotating Sails
      const mill = addOldWindmillRuins(B1, obs, -24.0, 66.0, 0.56, this, lanternTex, mats, low, addPool1);

      // E. Landmark #2: Glowing Fungal Fairy Ring (26, 71)
      // In its own group: Mycelord tears it up when he rises (mmo_duel.js).
      const BR = new GeoBatcher(mats, 26, 71), ringAt = obs.length;
      const poolMark = pools1.length;
      addFungalFairyRing(BR, obs, 26.0, 71.0, low, addPool1);
      const poolsR = pools1.splice(poolMark);
      for (let i = ringAt; i < obs.length; i++) obs[i]._ring = obs[i].r;
      const ringGrp = BR.buildGroup('fairy_ring');

      const grp1 = B1.buildGroup('south_highway_near');
      const poolMeshR = buildLightPoolMesh(this, 26, 71, poolsR); if (poolMeshR) ringGrp.add(poolMeshR);
      this.scene.add(ringGrp); if (this._duelRing) ringGrp.visible = false;
      if (mill && mill.sailMount) {
        grp1.add(mill.sailMount);
        this._windmillSails = mill.sailSpin;
      }
      const poolMesh1 = buildLightPoolMesh(this, 0, 66, pools1);
      if (poolMesh1) grp1.add(poolMesh1);
      const atmo1 = buildAtmoPoints(
        this, 0, 66,
        null,
        [[-22.0, 1.3, 68.0, 7.5], [3.0, 1.3, 52.0, 6.5]],
        low,
        [[26.0, 0.55, 71.0, 3.6]]
      );
      if (atmo1) grp1.add(atmo1);
      this.scene.add(grp1);
      this.worldProps.push(grp1);

      // ---- Group 2: Lakeside South Highway (z=108..194) + Mossy Wayside Stone Arch (z=126) ----
      const B2 = new GeoBatcher(mats, 20, 146);
      const pools2 = [];
      const addPool2 = (x, z, r, col, y, phase) => {
        const hy = wg ? wg.terrainHeight(x, z) : 0;
        pools2.push({ x, z, r, col, y: hy + (y || 0.08), phase: phase !== undefined ? phase : (pools2.length * 0.53 + 0.4) });
      };
      const rArch = sampleSouthRoad(wg, 126.0);
      addWaysideStoneArch(B2, obs, rArch.x, rArch.z, rArch.ang, this, lanternTex, addPool2, low);

      [[116, 1], [156, -1], [190, 1]].forEach(([mz, side]) => {
        const r = sampleSouthRoad(wg, mz);
        addMileMarker(B2, obs, r.x + r.nx * side * 6.4, r.z + r.nz * side * 6.4, r.ang);
      });
      [[144, 1], [168, -1], [192, 1]].forEach(([lz, side], k) => {
        const r = sampleSouthRoad(wg, lz);
        const lx = r.x + r.nx * side * 6.25, lzW = r.z + r.nz * side * 6.25;
        addStreetLantern(B2, this, lx, lzW, lanternTex, 1.2 + k * 1.7, side < 0 ? r.ang : (r.ang + Math.PI));
        addPool2(lx - r.nx * side * 0.85, lzW - r.nz * side * 0.85, 5.4, WARM_AMBER);
        obs.push({ x: lx, z: lzW, r: 0.45 });
      });

      const grp2 = B2.buildGroup('south_highway_lake');
      const poolMesh2 = buildLightPoolMesh(this, 20, 146, pools2);
      if (poolMesh2) grp2.add(poolMesh2);
      const px = this.player ? this.player.pos.x : 0;
      const pz = this.player ? this.player.pos.z : 0;
      grp2.visible = ((20 - px) * (20 - px) + (146 - pz) * (146 - pz)) <= 12100;
      this.scene.add(grp2);
      this.worldProps.push(grp2);
    },

    // Lazy outpost registry: zero GPU buffer allocation on boot for far-away outposts!
    registerLazyOutpost(z, glowTex, blueTex) {
      if (!z || !OUTPOST_THEMES[z.id]) return false;
      this._lazyOutposts = this._lazyOutposts || [];
      const rec = { z, glowTex, blueTex, built: false };
      this._lazyOutposts.push(rec);
      // Immediately build only if player is already within 180m (typically false at boot in Bastion)
      const px = this.player ? this.player.pos.x : 0;
      const pz = this.player ? this.player.pos.z : 0;
      if (Math.hypot(z.center[0] - px, z.center[1] - pz) <= 180) {
        rec.built = true;
        this.buildZoneOutpost(z, glowTex, blueTex);
      }
      return true;
    },

    ensureNearbyOutposts(force) {
      const now = performance.now();
      if (!force && now - (this._lazyOutpostT || 0) < 420) return;
      this._lazyOutpostT = now;
      if (!this.player) return;
      const px = this.player.pos.x, pz = this.player.pos.z;
      const list = this._lazyOutposts;
      if (list && list.length) {
        for (let i = 0; i < list.length; i++) {
          const rec = list[i];
          if (rec.built) continue;
          const dx = rec.z.center[0] - px, dz = rec.z.center[1] - pz;
          const d2 = dx*dx + dz*dz;
          if (d2 > 235*235) continue;
          // Stream before the 110 m visibility radius. Teleports must have
          // the full set of collisions and props before the next world tick.
          if (!rec.job) {
            const job = rec.job = this.outpostSteps(rec.z, rec.glowTex, rec.blueTex);
            const scene = this.scene;
            const pump = () => {
              if (rec.built || rec.job !== job || this.scene !== scene || this._lazyOutposts !== list) return;
              if (job.next().done) { rec.built = true; rec.job = null; }
              else requestAnimationFrame(pump);
            };
            if (d2 > 140*140) requestAnimationFrame(pump);
          }
          if (d2 <= 140*140) {
            while (!rec.job.next().done) { /* finish an interrupted approach */ }
            rec.built = true; rec.job = null;
          }
        }
      }
      const arenas = this._lazyArenas;
      if (arenas && arenas.length) {
        for (let i = 0; i < arenas.length; i++) {
          const rec = arenas[i];
          if (rec.built) continue;
          const dx = rec.cx - px, dz = rec.cz - pz;
          if (dx * dx + dz * dz <= 190 * 190) {
            rec.built = true;
            this.buildBossArena(rec.z, rec.isWorldBoss, rec.glowTex, rec.blueTex);
          }
        }
      }
      const rChunks = this._lazyRoadChunks;
      if (rChunks && rChunks.length) {
        for (let i = 0; i < rChunks.length; i++) {
          const rec = rChunks[i];
          if (rec.built) continue;
          const dx = rec.cx - px, dz = rec.cz - pz;
          if (dx * dx + dz * dz <= 195 * 195) {
            rec.built = true;
            this.buildZoneRoadChunk(rec);
          }
        }
      }
    },

    // Phase D: Lazy 185m Setpiece Boss Arena Registry (zero boot-time GPU buffers for distant bosses!)
    registerLazyBossArena(z, isWorldBoss, glowTex, blueTex) {
      const pos = isWorldBoss ? z.worldBossPos : z.bossPos;
      if (!z || !pos) return false;
      this._lazyArenas = this._lazyArenas || [];
      const rec = { z, isWorldBoss: !!isWorldBoss, cx: pos[0], cz: pos[1], glowTex, blueTex, built: false };
      this._lazyArenas.push(rec);
      const px = this.player ? this.player.pos.x : 0;
      const pz = this.player ? this.player.pos.z : 0;
      if (Math.hypot(rec.cx - px, rec.cz - pz) <= 190) {
        rec.built = true;
        this.buildBossArena(z, rec.isWorldBoss, glowTex, blueTex);
      }
      return true;
    },

    buildZoneOutpost(z, glowTex, blueTex) {
      const job = this.outpostSteps(z, glowTex, blueTex);
      let step;
      do { step = job.next(); } while (!step.done);
      return step.value;
    },

    *outpostSteps(z, glowTex, blueTex) {
      if (!z || !this.scene || !this.worldGen) return false;
      const th = OUTPOST_THEMES[z.id] || OUTPOST_THEMES.meadows;
      const wg = this.worldGen;
      const low = isLowTier(this);
      const mats = buildSharedMaterials(this);
      const flameTex = th.useBlueGlow ? (blueTex || glowTex) : (glowTex || blueTex);
      const [cx, cz] = z.center;
      const wpX = cx + 8, wpZ = cz + 6;
      const hasQG = z.id !== 'meadows';
      const qgX = cx - 3, qgZ = cz + 2;
      const rng = makeRng((z.idx + 1) * 0x9E3779B1);
      if (!this.worldObstacles) this.worldObstacles = [];
      if (!this.worldProps) this.worldProps = [];

      const B = new GeoBatcher(mats, cx, cz);
      const obs = this.worldObstacles;
      const pools = [];
      const addPool = (x, z, r, col, y) => pools.push({ x, z, r, col, y: y || 0.08, phase: pools.length * 0.41 });
      const poolWarm = th.useBlueGlow ? [0.24, 0.92, 0.94] : [1.0, 0.56, 0.18];
      const poolCyan = [0.22, 0.94, 0.98];
      const R = 20.0, BAYS = 24, dA = (Math.PI * 2) / BAYS;

      // 1) Road-aware 2-bay (~10.2m wide) gate openings so roads stay clear & crowned with themed gatehouses
      const bayRd = new Array(BAYS);
      const bayOpen = new Array(BAYS).fill(false);
      let minRd = 1e9, minBay = 0;
      for (let i = 0; i < BAYS; i++) {
        const a = (i + 0.5) * dA;
        const rd = wg.roadDist(cx + Math.cos(a) * R, cz + Math.sin(a) * R);
        bayRd[i] = rd;
        if (rd < minRd) { minRd = rd; minBay = i; }
        if (rd < 5.8) bayOpen[i] = true;
      }
      if (!bayOpen.some(Boolean)) {
        bayOpen[minBay] = true; bayOpen[(minBay + 1) % BAYS] = true;
      }
      const gates = [];
      const visited = new Array(BAYS).fill(false);
      for (let i = 0; i < BAYS; i++) {
        if (!bayOpen[i] || visited[i]) continue;
        let s = i;
        while (bayOpen[(s - 1 + BAYS) % BAYS] && (s - 1 + BAYS) % BAYS !== i) s = (s - 1 + BAYS) % BAYS;
        const run = [];
        let cur = s;
        while (bayOpen[cur] && !visited[cur] && run.length < BAYS) {
          visited[cur] = true; run.push(cur); cur = (cur + 1) % BAYS;
        }
        if (run.length > 2) {
          let bestIdx = 0, bestSum = 1e9;
          for (let r = 0; r < run.length - 1; r++) {
            const sm = bayRd[run[r]] + bayRd[run[r + 1]];
            if (sm < bestSum) { bestSum = sm; bestIdx = r; }
          }
          const keepA = run[bestIdx], keepB = run[bestIdx + 1];
          run.forEach((bi) => { if (bi !== keepA && bi !== keepB) bayOpen[bi] = false; });
          gates.push({ start: keepA, count: 2 });
        } else {
          gates.push({ start: run[0], count: run.length });
        }
      }

      yield;
      // 2) Biome-Themed Gatehouses framing every road entrance
      gates.forEach((g) => {
        const a0 = g.start * dA, a1 = (g.start + g.count) * dA;
        const x0 = cx + Math.cos(a0) * R, z0 = cz + Math.sin(a0) * R;
        const x1 = cx + Math.cos(a1) * R, z1 = cz + Math.sin(a1) * R;
        const span = Math.hypot(x1 - x0, z1 - z0);
        const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
        const gYaw = Math.atan2(mx - cx, mz - cz);
        const spanAng = Math.atan2(x1 - x0, z1 - z0);
        const isStoneGate = th.wallKind !== 'palisade';

        [[x0, z0, -1], [x1, z1, 1]].forEach(([px, pz, side]) => {
          const outX = Math.sin(gYaw), outZ = Math.cos(gYaw);
          if (isStoneGate) {
            // Monumental themed stone / obsidian / aether / gilded gate pier
            B.box('stoneDark', 1.85, 1.0, 1.85, px, 0.5, pz, gYaw, 0, 0, 0.36, th.baseTint);
            B.box(th.wallMat || 'stone', 1.48, 4.75, 1.48, px, 2.375, pz, gYaw, 0, 0, 0.35, th.wallTint);
            B.box(th.trimMat || 'stoneDark', 1.72, 0.36, 1.72, px, 4.85, pz, gYaw, 0, 0, 0.4, null, false);
            if (th.wallKind === 'aether' || th.wallKind === 'citadel') {
              B.cone(th.fireMat, 0.45, 1.25, 6, px, 5.65, pz, 0.2, 0.5);
            } else if (th.wallKind === 'obsidian' || th.wallKind === 'gothic') {
              B.cone('iron', 0.32, 1.15, 4, px, 5.55, pz, gYaw + Math.PI * 0.25, 0.5);
            } else if (th.snowCap) {
              B.box('snow', 1.65, 0.26, 1.65, px, 5.10, pz, gYaw, 0, 0, 0.4, null, false);
            }
          } else {
            B.cyl('stoneDark', 0.68, 0.88, 0.92, 6, px, 0.46, pz, 0, 0, 0, 0.42, th.baseTint);
            B.cyl('timber', 0.34, 0.38, 4.45, 6, px, 2.22, pz, 0, 0, 0, 0.45, th.wallTint);
          }
          const bOff = isStoneGate ? 0.84 : 0.48;
          const bx = px + outX * bOff, bz = pz + outZ * bOff;
          B.panel('banner', 0.94, 2.15, 0.06, bx, 2.35, bz, gYaw, 0, 0, th.bannerTint);
          B.box(th.trimMat || 'timber', 1.12, 0.12, 0.14, bx, 3.45, bz, gYaw, 0, 0, 0.5, null, false);
          const lx = px + outX * (bOff + 0.28), lz = pz + outZ * (bOff + 0.28);
          B.panel(th.lanternMat || 'windowGlow', 0.32, 0.44, 0.32, lx, 3.65, lz, gYaw, 0, 0);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 3.65, lz, 1.45, flameTex, side * 1.1 + g.start);
          addPool(lx, lz, 4.6, poolWarm);
          obs.push({ x: px, z: pz, r: isStoneGate ? 1.15 : 0.85 });
        });

        // Overhead Gate Archway / Pitched Roof Beam (4.3m+ walkable clearance!)
        if (span <= 12.2) {
          if (th.wallKind === 'aether' || th.wallKind === 'citadel') {
            B.box(th.wallMat || 'stoneDark', 1.25, 0.85, span + 1.0, mx, 4.72, mz, spanAng, 0, 0, 0.36, th.wallTint, false);
            B.box(th.trimMat || 'gold', 1.42, 0.22, span + 1.2, mx, 5.22, mz, spanAng, 0, 0, 0.4, null, false);
            B.box('crystalGlow', 1.36, 0.16, span + 0.6, mx, 4.55, mz, spanAng, 0, 0, 0.5, null, false);
          } else if (th.wallKind === 'obsidian' || th.wallKind === 'gothic') {
            B.box('stoneDark', 1.35, 0.95, span + 1.0, mx, 4.75, mz, spanAng, 0, 0, 0.36, th.wallTint, false);
            B.box('iron', 1.45, 0.18, span + 1.1, mx, 5.30, mz, spanAng, 0, 0, 0.45, null, false);
            const spN = Math.max(4, Math.floor(span / 1.5));
            for (let si = 0; si < spN; si++) {
              const sf = (si + 0.5) / spN;
              const sx = x0 + (x1 - x0) * sf, sz = z0 + (z1 - z0) * sf;
              B.cone('iron', 0.16, 0.68, 4, sx, 5.72, sz, spanAng, 0.5);
              B.box('iron', 0.10, 0.72, 0.10, sx, 4.05, sz, spanAng, 0, 0, 0.5, null, false);
            }
          } else if (th.wallKind === 'sandstone') {
            B.box('stone', 1.35, 0.88, span + 1.0, mx, 4.65, mz, spanAng, 0, 0, 0.36, th.wallTint, false);
            B.box('canvasCrimson', 2.25, 0.14, span + 0.6, mx, 5.24, mz, spanAng, 0, 0, 0.32, null, false);
          } else {
            // Timber Palisade & Nordic Pitched Shingle Gatehouse Roof
            B.box('timber', 0.52, 0.48, span + 1.0, mx, 4.38, mz, spanAng, 0, 0, 0.45, null, false);
            B.gableRoof(th.roofMat || 'shingleWarm', 'timber', 1.85, 1.05, span + 1.5, 0.28, mx, 4.58, mz, spanAng, 0.46);
            if (th.snowCap) B.gableRoof('snow', null, 1.98, 0.96, span + 1.58, 0.22, mx, 4.76, mz, spanAng, 0.4);
            B.box('timber', 0.22, 0.20, span + 2.0, mx, 5.66 + (th.snowCap ? 0.12 : 0), mz, spanAng, 0, 0, 0.48, null, false);
          }
        }
      });

      yield;
      // 3) Pick 2 balanced perimeter corners for Watchtowers / Spires
      const closedBays = [];
      for (let i = 0; i < BAYS; i++) {
        if (!bayOpen[i] && !bayOpen[(i + 1) % BAYS] && !bayOpen[(i - 1 + BAYS) % BAYS]) closedBays.push(i);
      }
      const towerBays = [];
      if (closedBays.length >= 2) {
        const b1 = closedBays[Math.floor(closedBays.length * 0.25)];
        towerBays.push(b1);
        let bestB2 = closedBays[0], bestSep = -1;
        closedBays.forEach((bi) => {
          const da = Math.abs(Math.atan2(Math.sin((bi - b1) * dA), Math.cos((bi - b1) * dA)));
          const score = Math.min(da, Math.abs(da - 2.35) < 0.8 ? da + 1.2 : da);
          if (score > bestSep) { bestSep = score; bestB2 = bi; }
        });
        if (bestB2 !== b1) towerBays.push(bestB2);
      }

      // 4) Continuous Biome-Matched Perimeter Wall on all closed bays!
      const lance = th.wallKind === 'gothic' ? new T.OctahedronGeometry(1,0).scale(.09,.27,.145) : null;
      const stockade = th.wallKind === 'palisade' ? palisadeKit(B,low,th,2*R*Math.sin(dA*.5),rng) : null;
      for (let i = 0; i < BAYS; i++) {
        if (i % 3 === 0) yield;
        if (bayOpen[i]) continue;
        const a0 = i * dA, a1 = (i + 1) * dA;
        const x0 = cx + Math.cos(a0) * R, z0 = cz + Math.sin(a0) * R;
        const x1 = cx + Math.cos(a1) * R, z1 = cz + Math.sin(a1) * R;
        const dx = x1 - x0, dz = z1 - z0, segLen = Math.hypot(dx, dz);
        const segAng = Math.atan2(dx, dz);
        const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
        const midA = (a0 + a1) * 0.5, inX = -Math.cos(midA), inZ = -Math.sin(midA);

        if (th.wallKind === 'palisade') {
          stockade(x0,z0,dx,dz,Math.atan2(-inX,-inZ),
                   i%4===0 || bayOpen[(i+1)%BAYS] || bayOpen[(i+BAYS-1)%BAYS]);
        } else if (th.wallKind === 'gothic') {
          // Catacombs: Dark-Slate Masonry Base Wall + Wrought-Iron Spear Fence + Pier Posts
          B.box('stoneDark', 1.28, 1.55, segLen + 0.15, mx, 0.775, mz, segAng, 0, 0, 0.36, th.wallTint);
          B.box('stoneDark', 1.44, 0.24, segLen + 0.18, mx, 1.62, mz, segAng, 0, 0, 0.38, th.baseTint, false);
          B.box('stoneDark', 1.35, 3.25, 1.35, x0, 1.625, z0, segAng, 0, 0, 0.36, th.wallTint);
          B.cone('stoneDark', 0.75, 0.72, 4, x0, 3.60, z0, segAng + Math.PI * 0.25, 0.4, th.baseTint);
          B.box('iron', 0.14, 0.12, segLen, mx, 2.95, mz, segAng, 0, 0, 0.5, null, false);
          // Between piers, step the wrought lances into a pointed arch. A
          // single gilt leaf and its clasp mark the centre of each bay.
          const bars = low ? 5 : 7;
          for (let k = 0; k < bars; k++) {
            const t = k / (bars-1), f = .18 + .64*t;
            const bx = x0 + dx*f, bz = z0 + dz*f;
            const h = 1.45 + .40 * (1 - Math.abs(2*t - 1))**2;
            B.box('iron',.097,h,.097,bx,1.70+h*.5,bz,segAng,0,0,.5,null,false);
            B.pushGeo(t===.5 ? 'gold' : 'iron',lance,bx,1.84+h,bz,segAng,0,0,[.86,.90,1.15],false);
          }
          if (!low) B.box('gold',.19,.22,.22,mx,2.95,mz,segAng,Math.PI/4,0,.5,null,false);
        } else if (th.wallKind === 'sandstone') {
          // Badlands: Thick Battered Terracotta Sandstone Rampart + Spiked Barricade Merlons
          B.box('stoneDark', 1.68, 0.72, segLen + 0.16, mx, 0.36, mz, segAng, 0, 0, 0.35, th.baseTint);
          B.box('stone', 1.32, 2.65, segLen + 0.12, mx, 1.325, mz, segAng, 0, 0, 0.34, th.wallTint);
          B.box('stone', 1.55, 3.15, 1.25, x0, 1.575, z0, segAng, 0, 0, 0.36, th.wallTint);
          for (let m = 0; m < 2; m++) {
            const f = (m + 0.5) / 2;
            B.box('stone', 0.72, 0.68, segLen * 0.36, x0 + dx * f - inX * 0.28, 2.95, z0 + dz * f - inZ * 0.28, segAng, 0, 0, 0.38, th.wallTint, false);
          }
          // Outward angled wooden desert defense stakes
          const spN = low ? 2 : 3;
          for (let s = 0; s < spN; s++) {
            const f = (s + 0.5) / spN;
            B.cyl('timber', 0.06, 0.14, 1.85, 5, x0 + dx * f - inX * 1.15, 0.65, z0 + dz * f - inZ * 1.15, Math.atan2(-inX, -inZ), 0.72, 0, 0.45);
          }
        } else if (th.wallKind === 'nordic') {
          // Frostpeak: Heavy Snow-Capped Granite Fortress Wall + Timber Walkway + Snowdrifts
          B.box('stoneDark', 1.65, 0.78, segLen + 0.16, mx, 0.39, mz, segAng, 0, 0, 0.35, th.baseTint);
          B.box('stone', 1.38, 2.85, segLen + 0.12, mx, 1.425, mz, segAng, 0, 0, 0.34, th.wallTint);
          B.box('snow', 1.52, 0.28, segLen + 0.14, mx, 2.95, mz, segAng, 0, 0, 0.4, null, false);
          B.box('snow', 0.85, 0.45, segLen, mx - inX * 1.05, 0.22, mz - inZ * 1.05, segAng, 0, 0, 0.4);
          for (let m = 0; m < 2; m++) {
            const f = (m + 0.5) / 2;
            const px = x0 + dx * f - inX * 0.32, pz = z0 + dz * f - inZ * 0.32;
            B.box('stone', 0.65, 0.72, segLen * 0.36, px, 3.25, pz, segAng, 0, 0, 0.38, th.wallTint, false);
            B.box('snow', 0.74, 0.20, segLen * 0.38, px, 3.68, pz, segAng, 0, 0, 0.4, null, false);
          }
          const wkX = mx + inX * 1.08, wkZ = mz + inZ * 1.08;
          B.box('timber', 1.15, 0.20, segLen + 0.16, wkX, 1.75, wkZ, segAng, 0, 0, 0.45, null, false);
        } else if (th.wallKind === 'aether' || th.wallKind === 'citadel') {
          // Astral Breach & Chrono Citadel: Armored Bulkhead Walls + Glowing Conduit Strips + Crown Pylons
          B.box('stoneDark', 1.62, 0.72, segLen + 0.16, mx, 0.36, mz, segAng, 0, 0, 0.36, th.baseTint);
          B.box(th.wallMat, 1.32, 3.05, segLen + 0.12, mx, 1.525, mz, segAng, 0, 0, 0.35, th.wallTint);
          B.box(th.trimMat, 1.48, 0.26, segLen + 0.16, mx, 3.12, mz, segAng, 0, 0, 0.4, null, false);
          // Glowing cyan energy conduit ribbon wrapping the bastion wall
          B.box('crystalGlow', 1.44, 0.18, segLen + 0.08, mx, 2.25, mz, segAng, 0, 0, 0.5, null, false);
          // Pier pylon at bay joint
          B.box(th.wallMat, 1.55, 3.65, 1.35, x0, 1.825, z0, segAng, 0, 0, 0.36, th.wallTint);
          B.box(th.trimMat, 1.65, 0.22, 1.45, x0, 3.72, z0, segAng, 0, 0, 0.45, null, false);
          if (i % 2 === 0) B.cone('crystalGlow', 0.32, 0.85, 5, x0, 4.25, z0, segAng, 0.5);
        } else {
          // Infernal Rift: Charred Obsidian Fortress Wall + Molten Magma Seam + Brutal Iron War-Spikes
          B.box('stoneDark', 1.72, 0.82, segLen + 0.16, mx, 0.41, mz, segAng, 0, 0, 0.36, th.baseTint);
          B.box('stoneDark', 1.42, 2.95, segLen + 0.12, mx, 1.475, mz, segAng, 0, 0, 0.35, th.wallTint);
          B.box('emberGlow', 1.50, 0.20, segLen + 0.06, mx, 1.62, mz, segAng, 0, 0, 0.5, null, false);
          B.box('iron', 1.52, 0.22, segLen + 0.14, mx, 3.04, mz, segAng, 0, 0, 0.45, null, false);
          const spN = low ? 2 : 3;
          for (let s = 0; s < spN; s++) {
            const f = (s + 0.5) / spN;
            B.cone('iron', 0.20, 0.92, 4, x0 + dx * f - inX * 0.28, 3.55, z0 + dz * f - inZ * 0.28, segAng, 0.5);
          }
        }

        obs.push({ x: x0 + dx * 0.28, z: z0 + dz * 0.28, r: 1.35 });
        obs.push({ x: x0 + dx * 0.72, z: z0 + dz * 0.72, r: 1.35 });
      }

      yield;
      // 5) Place the 2 Themed Perimeter Watchtowers / Spires
      towerBays.forEach((bi) => {
        const a = (bi + 0.5) * dA;
        const tx = cx + Math.cos(a) * (R - 1.45), tz = cz + Math.sin(a) * (R - 1.45);
        addOutpostTower(B, obs, tx, tz, Math.atan2(cx - tx, cz - tz), this, flameTex, low, th);
      });

      yield;
      // 5b) What the region is recognised by from the road
      try {
        addOutpostSkyline(B, obs, z, { wg, low, R, gates: gates.map((g) => { const a = (g.start + g.count * .5) * dA, a0 = g.start * dA, a1 = (g.start + g.count) * dA, x = cx + (Math.cos(a0) + Math.cos(a1)) * .5 * R, zz = cz + (Math.sin(a0) + Math.sin(a1)) * .5 * R; return { x, z: zz, yaw: Math.atan2(x - cx, zz - cz), road: wg.roadDist(x, zz), a }; }).sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z)) });      // the gate on the town's side first
      } catch (e) { console.warn('[outpost] skyline', z.id, e); }
      yield;

      // 6) Stepped Octagonal Stone Dais beneath the Waypoint Shrine (wpX, wpZ)
      const daisSegs = low ? 6 : 8;
      B.cyl('stoneDark', 3.35, 3.65, 0.22, daisSegs, wpX, 0.11, wpZ, Math.PI / 8, 0, 0, 0.38, th.baseTint);
      B.cyl(th.wallMat || 'stone', 2.65, 2.85, 0.34, daisSegs, wpX, 0.21, wpZ, Math.PI / 8, 0, 0, 0.38, th.wallTint);
      B.cyl('stoneDark', 1.95, 2.10, 0.44, daisSegs, wpX, 0.26, wpZ, Math.PI / 8, 0, 0, 0.38, th.baseTint);
      if (th.wallKind === 'citadel' || th.wallKind === 'aether') {
        B.cyl(th.wallKind === 'citadel' ? 'gold' : 'crystalGlow', 2.75, 2.75, 0.05, daisSegs, wpX, 0.39, wpZ, Math.PI / 8, 0, 0, 0.5, null, false);
      }
      addPool(wpX, wpZ, 6.6, poolCyan, 0.32);

      // 7) Cohesive Interior Camp Layout (respects roads, waypoint, quest giver)
      const placed = [];
      const fitsInside = (x, zPos, r, minRoad = 6.2) => {
        if (Math.hypot(x - cx, zPos - cz) > R - r - 2.4) return false;
        if (wg.roadDist(x, zPos) < minRoad) return false;
        if (Math.hypot(x - wpX, zPos - wpZ) < r + 4.3) return false;
        if (hasQG && Math.hypot(x - qgX, zPos - qgZ) < r + 3.1) return false;
        for (let i = 0; i < placed.length; i++) {
          if (Math.hypot(x - placed[i].x, zPos - placed[i].z) < placed[i].r + r + 1.35) return false;
        }
        return true;
      };
      const pickCampSlot = (rMin, rMax, obsR, minRoad, preferA) => {
        for (let pass = 0; pass < 2; pass++) {
          const rdReq = pass === 0 ? minRoad : Math.max(4.4, minRoad - 1.8);
          let best = null, bestScore = -1e9;
          for (let r = rMin; r <= rMax + 0.01; r += Math.max(1.5, (rMax - rMin) * 0.5)) {
            for (let deg = 0; deg < 360; deg += 10) {
              const a = deg * Math.PI / 180;
              const x = cx + Math.cos(a) * r, zPos = cz + Math.sin(a) * r;
              if (!fitsInside(x, zPos, obsR, rdReq)) continue;
              let sc = Math.min(16, wg.roadDist(x, zPos)) * 0.7;
              if (preferA != null) {
                const da = Math.abs(Math.atan2(Math.sin(a - preferA), Math.cos(a - preferA)));
                sc -= da * 3.5;
              }
              if (sc > bestScore) { bestScore = sc; best = { x, z: zPos, a }; }
            }
          }
          if (best) return best;
        }
        return null;
      };

      yield;
      // A) Themed Garrison Lodge / Sanctum / Command Bunker
      const lodgeSlot = pickCampSlot(10.6, 12.8, 3.8, 7.0, -Math.PI * 0.5);
      if (lodgeSlot) {
        addMedievalLodge(B, obs, lodgeSlot.x, lodgeSlot.z, Math.atan2(cx - lodgeSlot.x, cz - lodgeSlot.z), Object.assign({ low }, th.lodge));
        addPool(lodgeSlot.x * 0.72 + cx * 0.28, lodgeSlot.z * 0.72 + cz * 0.28, 4.8, poolWarm);
        placed.push({ x: lodgeSlot.x, z: lodgeSlot.z, r: 4.0 });
      }

      yield;
      // B) Command pavilion and field ledger
      const tentSlot = pickCampSlot(10.2, 12.6, 2.8, 6.2, lodgeSlot ? lodgeSlot.a + 0.62 : 0.4);
      if (tentSlot) {
        const dispatch = addOutpostPavilion(B, obs, tentSlot.x, tentSlot.z, Math.atan2(cx - tentSlot.x, cz - tentSlot.z), this, flameTex, th);
        if (z.id === 'meadows') this._watchDesk = dispatch;
        addPool(tentSlot.x * 0.78 + cx * 0.22, tentSlot.z * 0.78 + cz * 0.22, 4.2, poolWarm);
        placed.push({ x: tentSlot.x, z: tentSlot.z, r: 3.1 });
      }

      // C) Crackling Campfire / Resonance Brazier Ring + 4 Benches
      const fireSlot = pickCampSlot(3.5, 11.8, 2.2, 4.4, lodgeSlot ? lodgeSlot.a - 0.85 : Math.PI * 0.75)
        || pickCampSlot(4.0, 13.5, 1.9, 3.2, -Math.PI * 0.25);
      if (fireSlot) {
        addCampfireAndBenches(B, this, obs, fireSlot.x, fireSlot.z, flameTex, z.idx * 1.4, th);
        addPool(fireSlot.x, fireSlot.z, 6.4, poolWarm);
        placed.push({ x: fireSlot.x, z: fireSlot.z, r: 3.0 });
      }

      yield;
      // D) Field Forge Hearth / Resonance Relay Console + Sculpted Anvil, Quenching Barrel & Weapon Rack
      const forgeSlot = pickCampSlot(10.8, 13.8, 2.1, 5.2, tentSlot ? tentSlot.a + 0.55 : -1.2);
      const outSparks = [];
      const emberCol = th.useBlueGlow ? [0.32, 0.96, 1.0] : [1.0, 0.56, 0.18];
      if (fireSlot) outSparks.push([fireSlot.x, 1.08, fireSlot.z, 0.46, 'ember', emberCol]);
      if (forgeSlot) {
        const fyaw = Math.atan2(cx - forgeSlot.x, cz - forgeSlot.z);
        const fCos = Math.cos(fyaw), fSin = Math.sin(fyaw);
        const toF = (lx, lz) => [forgeSlot.x + lx * fCos + lz * fSin, forgeSlot.z - lx * fSin + lz * fCos];
        B.box(th.wallMat || 'stone', 1.95, 1.10, 1.65, forgeSlot.x, 0.55, forgeSlot.z, fyaw, 0, 0, 0.4, th.wallTint);
        B.box('stoneDark', 1.35, 1.48, 1.05, forgeSlot.x - fSin * 0.32, 1.78, forgeSlot.z - fCos * 0.32, fyaw, 0, 0, 0.4, th.baseTint, false);
        B.box(th.fireMat || 'emberGlow', 1.15, 0.34, 0.88, forgeSlot.x + fSin * 0.16, 1.20, forgeSlot.z + fCos * 0.16, fyaw, 0, 0, 0.5, null, false);
        const [avx, avz] = toF(1.52, 0.18);
        if (th.wallKind === 'aether' || th.wallKind === 'citadel') {
          // Arcane calibration crystal pedestal instead of wooden stump
          B.cyl('stoneDark', 0.36, 0.44, 0.72, 6, avx, 0.36, avz, fyaw, 0, 0, 0.4, th.baseTint);
          B.cyl(th.trimMat || 'gold', 0.40, 0.40, 0.08, 6, avx, 0.74, avz, fyaw, 0, 0, 0.5, null, false);
          B.cone('crystalGlow', 0.24, 0.72, 6, avx, 1.16, avz, fyaw, 0.5);
          outSparks.push([avx, 1.24, avz, 0.62, 'ember', [0.36, 0.96, 1.0]]);
        } else {
          addSculptedAnvil(B, avx, avz, fyaw + 0.32, true);
          const [qbx, qbz] = toF(1.42, 1.05);
          addQuenchingBarrel(B, qbx, qbz);
          outSparks.push([avx, 1.06, avz, 1.05, 'anvil', [1.0, 0.84, 0.34]]);
        }
        const [wrx, wrz] = toF(-1.58, 0.16);
        addWeaponRack(B, wrx, wrz, fyaw, low);
        if (this.addFlameGlowSprite) this.addFlameGlowSprite(forgeSlot.x + fSin * 0.16, 1.58, forgeSlot.z + fCos * 0.16, 1.65, flameTex, 2.2);
        outSparks.push([forgeSlot.x + fSin * 0.16, 1.44, forgeSlot.z + fCos * 0.16, 0.36, 'ember', emberCol]);
        addPool(forgeSlot.x, forgeSlot.z, 4.6, poolWarm);
        obs.push({ x: forgeSlot.x, z: forgeSlot.z, r: 1.55 });
        placed.push({ x: forgeSlot.x, z: forgeSlot.z, r: 2.3 });
      }

      // D2) Biome War-Banner Standard & Lantern framing each Outpost Quest Giver
      if (hasQG) {
        const cands = [[-1.65, -1.25], [1.65, -1.25], [-1.75, 0.45], [1.75, 0.45]];
        let bestB = null, bestRd = -1;
        for (let ci = 0; ci < cands.length; ci++) {
          const cx2 = qgX + cands[ci][0], cz2 = qgZ + cands[ci][1];
          if (Math.hypot(cx2 - cx, cz2 - cz) >= R - 2.4) continue;
          if (Math.hypot(cx2 - wpX, cz2 - wpZ) < 4.0) continue;
          let blocked = false;
          for (let pi = 0; pi < placed.length; pi++) {
            if (Math.hypot(cx2 - placed[pi].x, cz2 - placed[pi].z) < placed[pi].r + 0.85) { blocked = true; break; }
          }
          if (blocked) continue;
          const rd = wg.roadDist(cx2, cz2);
          if (rd > bestRd) { bestRd = rd; bestB = [cx2, cz2]; }
        }
        if (bestB && bestRd >= 1.4) {
          const bx = bestB[0], bz = bestB[1];
          const byaw = Math.atan2(cx - bx, cz - bz);
          const bCos = Math.cos(byaw), bSin = Math.sin(byaw);
          B.cyl('stoneDark', 0.36, 0.44, 0.28, 6, bx, 0.14, bz, 0, 0, 0, 0.45, th.baseTint);
          B.cyl(th.trimMat || 'iron', 0.065, 0.085, 3.65, 6, bx, 1.96, bz, 0, 0, 0, 0.5);
          B.box(th.trimMat || 'gold', 1.18, 0.10, 0.10, bx + bSin * 0.12, 3.48, bz + bCos * 0.12, byaw, 0, 0, 0.5, null, false);
          B.panel('banner', 0.94, 1.92, 0.05, bx + bSin * 0.12, 2.46, bz + bCos * 0.12, byaw, 0, 0, th.bannerTint);
          const lx = bx + bCos * 0.62 + bSin * 0.16, lz = bz - bSin * 0.62 + bCos * 0.16;
          B.panel(th.lanternMat || 'windowGlow', 0.24, 0.34, 0.24, lx, 3.22, lz, byaw, 0, 0);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 3.22, lz, 1.05, flameTex, z.idx * 0.9);
          addPool(bx, bz, 3.6, poolWarm);
          obs.push({ x: bx, z: bz, r: 0.45 });
        }
      }

      // E) Supply Wagon + Crate/Barrel cluster (on non-sci-fi zones, skip extra props on ultra-low if crowded)
      const wagSlot = pickCampSlot(11.2, 13.8, 2.0, 6.2, lodgeSlot ? lodgeSlot.a - 0.65 : 2.2);
      if (wagSlot && this.placeMMOProp) {
        if (th.wallKind === 'aether') {
          this.placeMMOProp('prop_access_point.glb', wagSlot.x, wagSlot.z, 1.22, Math.atan2(cx - wagSlot.x, cz - wagSlot.z), 0.9);
          if (!low) this.placeMMOProp('prop_crate.glb', wagSlot.x - 1.7, wagSlot.z + 1.1, 1.15, -0.4, 0.6);
        } else {
          const wyaw = Math.atan2(cx - wagSlot.x, cz - wagSlot.z) + Math.PI * 0.45;
          this.placeMMOProp('prop_wagon.glb', wagSlot.x, wagSlot.z, 1.08, wyaw, 1.55);
          if (!low) {
            this.placeMMOProp('prop_barrel.glb', wagSlot.x + 1.8, wagSlot.z + 1.1, 1.18, 0.3, 0.55);
            this.placeMMOProp('prop_crate.glb', wagSlot.x - 1.7, wagSlot.z + 1.2, 1.15, -0.4, 0.6);
          }
        }
      }

      yield;
      const grp = B.buildGroup('outpost_' + z.id);
      const poolMesh = buildLightPoolMesh(this, cx, cz, pools);
      if (poolMesh) grp.add(poolMesh);
      const outChimneys = (!low && lodgeSlot && th.lodge && th.lodge.chimney) ? [[lodgeSlot.x, 7.2, lodgeSlot.z]] : null;
      if (outChimneys || outSparks.length) {
        const atmoPts = buildAtmoPoints(this, cx, cz, outChimneys, null, low, null, outSparks);
        if (atmoPts) grp.add(atmoPts);
      }
      const px = this.player ? this.player.pos.x : 0;
      const pz = this.player ? this.player.pos.z : 0;
      grp.visible = ((cx - px) * (cx - px) + (cz - pz) * (cz - pz)) <= 12100;
      this.scene.add(grp);
      this.worldProps.push(grp);
      return true;
    },

    // =========================================================================
    // 6. Phase D — Lazy Setpiece Boss Arenas (All 11 Zone & World Bosses)
    //    Flagship 3: Mycelord Fungal Amphitheater, Ignaroth Dragon Crater,
    //    Malakor Chrono Clockwork Sanctum + Themed Rings for Every Biome!
    // =========================================================================
    buildBossArena(z, isWorldBoss, glowTex, blueTex) {
      const pos = isWorldBoss ? z.worldBossPos : z.bossPos;
      if (!z || !pos || !this.scene) return false;
      if (window.CR_TITAN && CR_TITAN.owns(z, isWorldBoss)) return true;
      if (isWorldBoss && ((window.CR_THORN && CR_THORN.owns(z)) || (window.CR_IGNAROTH && CR_IGNAROTH.owns(z)))) return true;                 // his ring of standing stones is built with the fight
      if (!isWorldBoss && window.CR_RUINS && CR_RUINS.owns(z)) return true;                    // mmo_ruins.js: the chapel and the war camp
      const cx = pos[0], cz = pos[1];
      const low = isLowTier(this);
      const mats = buildSharedMaterials(this);
      const wg = this.worldGen || (window.ChronoWorld && window.ChronoWorld.sharedWorld());
      if (!this.worldObstacles) this.worldObstacles = [];
      if (!this.worldProps) this.worldProps = [];
      const obs = this.worldObstacles;
      const R = isWorldBoss ? 30.0 : 23.0;
      const U = getSharedAtmoUniforms(this);
      const rng = makeRng((Math.round(cx) * 73856093) ^ (Math.round(cz) * 19349663) ^ (isWorldBoss ? 0xB0551 : 0xB0550));
      const flameTex = this._warmFlameTex || (this._warmFlameTex = this.createGlowSpriteTex('rgba(255, 225, 130, 0.95)', 'rgba(255, 105, 25, 0.42)'));
      const lanternTex = this._lanternHaloTex || (this._lanternHaloTex = this.createGlowSpriteTex('rgba(255, 224, 138, 0.78)', 'rgba(255, 148, 42, 0.0)'));
      const cyanTex = blueTex || this._cyanGlowTex || (this._cyanGlowTex = this.createGlowSpriteTex('#b8fff7', 'rgba(32,216,196,0.45)'));

      // Detect exact incoming branch-road angle so every arena opens a welcoming ~12-14m grand entrance toward the approach road!
      let entryAng = Math.PI * 0.5; // fallback south
      if (wg && wg.roadDist) {
        let bestD = 999;
        for (let deg = 0; deg < 360; deg += 5) {
          const a = deg * Math.PI / 180;
          const d = wg.roadDist(cx + Math.cos(a) * (R + 4), cz + Math.sin(a) * (R + 4));
          if (d < bestD) { bestD = d; entryAng = a; }
        }
      }
      const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      const inEntrance = (a, halfRad) => angDiff(a, entryAng) < (halfRad || 0.28);
      const isSouthCam = (a) => Math.sin(a) > 0.42; // +Z side toward default isometric ARPG camera

      const B = new GeoBatcher(mats, cx, cz);
      const pools = [];
      const addPool = (x, zPos, r, col, y, phase) => pools.push({ x, z: zPos, r, col, y: y || 0.085, phase: phase !== undefined ? phase : (pools.length * 0.47 + 0.1) });

      // Classify arena visual style
      let style = z.id;
      if (isWorldBoss && z.id === 'badlands') style = 'ignaroth';
      else if (isWorldBoss && z.id === 'frostpeak') style = 'frostpeak';
      else if (isWorldBoss && z.id === 'infernal') style = 'infernal';

      let floorMesh = null;
      let extraMeshes = [];
      let fairyZones = null;
      let fireflyZones = null;

      // -----------------------------------------------------------------------
      // FLAGSHIP #1: MYCELORD FUNGARON — FUNGAL AMPHITHEATER (meadows)
      // -----------------------------------------------------------------------
      if (style === 'meadows') {
        const mossyStone = [0.82, 0.94, 0.78];
        const darkMoss = [0.68, 0.80, 0.66];
        const segs = low ? 18 : 24;
        const dA = (Math.PI * 2) / segs;

        // 1) Stepped circular mossy stone amphitheater walls & seating tiers
        for (let i = 0; i < segs; i++) {
          const a = (i + 0.5) * dA;
          const segW = 2 * R * Math.sin(dA * 0.5) + 0.35;
          const segYaw = Math.atan2(Math.cos(a), Math.sin(a));
          if (inEntrance(a, 0.26)) {
            // Wide mossy stone entrance stairs welcoming hero into amphitheater
            for (let st = 0; st < 3; st++) {
              const sr = R - 0.8 + st * 1.15;
              const sx = cx + Math.cos(a) * sr, sz = cz + Math.sin(a) * sr;
              B.box('stone', segW + 0.4, 0.22 + st * 0.12, 1.18, sx, (0.22 + st * 0.12) * 0.5, sz, segYaw, 0, 0, 0.32, mossyStone);
            }
            continue;
          }
          const camLow = isSouthCam(a);
          const tiers = camLow ? 2 : 3;
          for (let tr = 0; tr < tiers; tr++) {
            const rr = R + 0.5 + tr * 1.45;
            const th = 0.78 + tr * 0.68 + (rng() - 0.5) * 0.18;
            const bx = cx + Math.cos(a) * rr, bz = cz + Math.sin(a) * rr;
            B.box(tr === 0 ? 'stoneDark' : 'stone', segW + tr * 0.38, th, 1.48, bx, th * 0.5, bz, segYaw, 0, 0, 0.30, tr === 0 ? darkMoss : mossyStone);
            if (!low && tr === tiers - 1 && i % 3 === 0) {
              // Tiny glowing cyan toadstool perched naturally on mossy wall ledge (no blocky green domes!)
              const mh = 0.55 + rng() * 0.35;
              B.cyl('stone', 0.10, 0.14, mh, 5, bx, th + mh * 0.45, bz, a, 0.1, 0, 0.45, [0.86, 0.94, 1.05]);
              B.dome('fairyCap', mh * 0.55, 1.15, 0.58, 1.15, 6, bx, th + mh * 0.88, bz, a, 0.08, 0, [0.32, 1.08, 1.16], false);
            }
          }
          obs.push({ x: cx + Math.cos(a) * (R + 1.2), z: cz + Math.sin(a) * (R + 1.2), r: 1.85 });
        }

        // 2) Colossal Bioluminescent Giant Fungal Spires + Hanging Lanterns + Gnarled Roots around northern/flanking rim
        const spireCount = low ? 7 : 10;
        const capPal = [
          [0.34, 1.08, 1.12], // glowing fairy teal-cyan
          [0.72, 0.62, 1.25], // royal luminous violet
          [0.42, 0.85, 1.22]  // azure-indigo
        ];
        for (let k = 0; k < spireCount; k++) {
          // Sweep full upper semicircle (-PI..0) + upper flanks so towering glowing canopies frame the entire arena vista!
          const a = -Math.PI * 1.04 + (k / (spireCount - 1)) * (Math.PI * 1.22);
          if (inEntrance(a, 0.30)) continue;
          const rr = R + 2.4 + (k % 2) * 0.9;
          const mx = cx + Math.cos(a) * rr, mz = cz + Math.sin(a) * rr;
          const tall = (k === 2 || k === 5 || k === 7) ? 9.8 : (6.8 + (k % 3) * 1.3);
          const capR = 3.3 + (k % 3) * 0.85;
          const leanInX = -Math.cos(a) * 0.26, leanInZ = -Math.sin(a) * 0.26;
          // Flared gnarled tree-roots wrapping the amphitheater ledge
          for (let rt = 0; rt < 3; rt++) {
            const ra = a + Math.PI + (rt - 1) * 0.55;
            const rx = mx + Math.cos(ra) * 1.75, rz = mz + Math.sin(ra) * 1.75;
            B.cyl('timber', 0.28, 0.62, 3.2, 6, rx, 1.35, rz, ra, 0.45, 0, 0.36, [0.76, 0.68, 0.52]);
          }
          // Thick curved cream-amber fungal stalk
          B.cyl('stone', capR * 0.20, capR * 0.34, tall, low ? 6 : 8, mx, tall * 0.48, mz, a, leanInZ, -leanInX, 0.30, [0.92, 0.88, 0.78]);
          // Giant glowing spotted mushroom canopy
          const topX = mx - Math.cos(a) * (tall * 0.16);
          const topZ = mz - Math.sin(a) * (tall * 0.16);
          B.dome('fairyCap', capR, 1.12, 0.58, 1.12, low ? 8 : 12, topX, tall * 0.88, topZ, a, leanInZ * 0.6, -leanInX * 0.6, capPal[k % capPal.length], false);
          // Warm glowing hanging forest lantern suspended beneath giant cap
          const lx = topX - Math.cos(a) * (capR * 0.42), lz = topZ - Math.sin(a) * (capR * 0.42);
          B.cyl('iron', 0.05, 0.05, 1.5, 4, lx, tall * 0.72, lz, 0, 0, 0, 0.5, null, false);
          B.panel('windowGlow', 0.58, 0.78, 0.58, lx, tall * 0.58, lz, a, 0, 0);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, tall * 0.58, lz, 1.6, lanternTex, k * 0.9);
          addPool(mx - Math.cos(a) * 3.8, mz - Math.sin(a) * 3.8, 7.2, [1.0, 0.68, 0.24], 0.09);
          // Baby glowing turquoise toadstool cluster at base
          for (let sm = 0; sm < (low ? 2 : 3); sm++) {
            const sa = a + Math.PI + (sm - 1) * 0.65;
            const bx = mx + Math.cos(sa) * 3.2, bz = mz + Math.sin(sa) * 3.2;
            const bh = 1.2 + sm * 0.45;
            B.cyl('stone', 0.16, 0.24, bh, 5, bx, bh * 0.5, bz, sa, 0, 0, 0.45, [0.85, 0.95, 1.05]);
            B.dome('fairyCap', bh * 0.55, 1.1, 0.6, 1.1, 6, bx, bh * 0.92, bz, sa, 0, 0, [0.35, 1.08, 1.15], false);
          }
          obs.push({ x: mx, z: mz, r: 2.2 });
        }

        // 3) Glowing Amphitheater Floor Disc (concentric mossy stone + bioluminescent cyan-teal fissures)
        const fMat = new T.ShaderMaterial({
          uniforms: { uTime: U.uTime, uNight: U.uNight },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
            uniform float uTime; uniform float uNight;
            varying vec2 vUv;
            float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float fn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
              return mix(mix(fh(i), fh(i + vec2(1.0, 0.0)), u.x), mix(fh(i + vec2(0.0, 1.0)), fh(i + vec2(1.0, 1.0)), u.x), u.y); }
            void main() {
              float r = length(vUv);
              if (r > 1.0) discard;
              float ang = atan(vUv.y, vUv.x);
              float n1 = fn(vUv * 5.2 + 2.1), n2 = fn(vUv * 14.0 - 1.7);
              // Concentric ancient stone flagstones + radial block joints
              float ringIdx = floor(r * 7.0);
              float ringF = fract(r * 7.0);
              float radF = fract((ang / 6.2831 + 0.5) * (8.0 + ringIdx * 4.0) + mod(ringIdx, 2.0) * 0.5);
              float grout = smoothstep(0.0, 0.065, min(min(ringF, 1.0 - ringF), min(radF, 1.0 - radF)));
              vec3 stoneC = mix(vec3(0.32, 0.36, 0.32), vec3(0.46, 0.50, 0.44), fh(vec2(ringIdx, floor(radF * 12.0)))) * mix(0.62, 1.0, grout);
              float moss = smoothstep(0.38, 0.72, n1 * 0.72 + n2 * 0.28 + (1.0 - r) * 0.16);
              vec3 col = mix(stoneC, mix(vec3(0.16, 0.42, 0.20), vec3(0.28, 0.58, 0.26), n2), moss * 0.68);
              // Bioluminescent cyan-teal spore pools & hairline rune glow
              float sporeSpot = smoothstep(0.66, 0.88, fn(vUv * 4.2 + vec2(1.4, -2.3))) * smoothstep(0.92, 0.35, r);
              float ringGlow = smoothstep(0.025, 0.0, abs(r - 0.52)) + smoothstep(0.02, 0.0, abs(r - 0.86)) * 0.7;
              float pulse = 0.78 + 0.22 * sin(uTime * 2.2 + r * 5.0);
              vec3 bio = vec3(0.18, 0.92, 0.88) * (sporeSpot * 0.65 + ringGlow * 0.42) * pulse * mix(0.75, 1.25, uNight);
              col = col * mix(0.95, 0.60, uNight) + bio;
              float alpha = smoothstep(1.0, 0.92, r) * 0.95;
              gl_FragColor = vec4(col, alpha);
            }`,
          transparent: true, depthWrite: false
        });
        fMat.userData.noTerrain = true;
        floorMesh = new T.Mesh(new T.PlaneGeometry((R + 0.8) * 2, (R + 0.8) * 2).rotateX(-Math.PI / 2), fMat);
        floorMesh.position.y = 0.045;
        floorMesh.renderOrder = 3;
        floorMesh.frustumCulled = false;

        addPool(cx, cz, 12.5, [0.18, 0.92, 0.86], 0.09, -1.5);
        addPool(cx - 8, cz - 7, 7.5, [0.58, 0.42, 1.0], 0.09, -2.8);
        addPool(cx + 8, cz - 6, 7.5, [0.22, 0.94, 0.90], 0.09, -4.1);
        fairyZones = [[cx, 0.9, cz, R * 0.72], [cx, 2.2, cz - R * 0.45, R * 0.5]];

      // -----------------------------------------------------------------------
      // FLAGSHIP #2: IGNAROTH DRAGON CRATER & INFERNAL CRUCIBLE (ignaroth / infernal)
      // -----------------------------------------------------------------------
      } else if (style === 'ignaroth' || style === 'infernal') {
        const basalt = [0.36, 0.33, 0.36];
        const obsidian = [0.22, 0.20, 0.24];
        const crimsonB = [1.35, 0.30, 0.22];
        const spikes = low ? 18 : 26;
        const dA = (Math.PI * 2) / spikes;

        // 1) Jagged asymmetrical obsidian & charred basalt volcanic crags + glowing lava seams
        for (let i = 0; i < spikes; i++) {
          const a = (i + 0.5) * dA;
          if (inEntrance(a, 0.24)) continue;
          const camLow = isSouthCam(a);
          const rr = R + 1.4 + (i % 2) * 1.3;
          const sx = cx + Math.cos(a) * rr, sz = cz + Math.sin(a) * rr;
          const h = camLow ? (2.8 + rng() * 1.8) : (5.8 + rng() * 5.2);
          const rad = 1.8 + rng() * 1.35;
          const yaw = Math.atan2(-Math.cos(a), -Math.sin(a));
          const tiltIn = 0.16 + rng() * 0.20;
          const tiltSide = (rng() - 0.5) * 0.24;
          // Chunky sheared volcanic cliff crag (tapered faceted prism leaning inward, NOT symmetric upright cones!)
          B.cyl('stoneDark', rad * 0.28, rad * 1.08, h, 5, sx, h * 0.44, sz, yaw + rng(), tiltIn, tiltSide, 0.28, i % 2 ? basalt : obsidian);
          // Paired asymmetrical lower rock shoulder for rugged jagged caldera silhouette
          const shA = a + 0.06 * (i % 2 ? 1 : -1);
          const shX = cx + Math.cos(shA) * (rr + 0.9), shZ = cz + Math.sin(shA) * (rr + 0.9);
          B.cyl('stoneDark', rad * 0.45, rad * 1.15, h * 0.56, 5, shX, h * 0.25, shZ, yaw + 0.8, -0.14, -tiltSide, 0.28, obsidian);
          if (!low && !camLow && i % 2 === 0) {
            const bx = cx + Math.cos(a) * (rr + 2.6), bz = cz + Math.sin(a) * (rr + 2.6);
            B.cyl('stoneDark', rad * 0.22, rad * 1.25, h * 0.78, 5, bx, h * 0.36, bz, yaw + 1.2, 0.22, tiltSide, 0.28, basalt);
          }
          // Glowing magma seam nestled at the inner base of crater crags
          if (i % 3 === 0) {
            const gx = cx + Math.cos(a) * (R + 0.3), gz = cz + Math.sin(a) * (R + 0.3);
            B.box('emberGlow', 0.65, 1.6, 0.45, gx, 0.75, gz, yaw, 0, 0.18, 0.5, null, false);
          }
          obs.push({ x: sx, z: sz, r: rad * 0.9 });
        }

        // 2) Ancient Colossal Curved Dragon Rib-Bones framing the northern crest (Ignaroth's Lair signature!)
        if (style === 'ignaroth') {
          const boneCol = [0.98, 0.94, 0.84];
          [-0.78, -0.40, 0.40, 0.78].forEach((offA) => {
            const a = -Math.PI * 0.5 + offA;
            if (inEntrance(a, 0.25)) return;
            const bx = cx + Math.cos(a) * (R + 2.0), bz = cz + Math.sin(a) * (R + 2.0);
            const inX = -Math.cos(a), inZ = -Math.sin(a);
            const yaw = Math.atan2(inX, inZ);
            // 3 thick curved ivory dragon-rib segments arching dramatically inward over the crater rim
            B.cyl('snow', 0.62, 0.92, 4.8, 6, bx, 2.3, bz, yaw, 0.24, 0, 0.4, boneCol);
            B.cyl('snow', 0.46, 0.62, 4.4, 6, bx + inX * 1.5, 6.2, bz + inZ * 1.5, yaw, 0.66, 0, 0.4, boneCol, false);
            B.cone('snow', 0.46, 3.8, 5, bx + inX * 4.3, 9.0, bz + inZ * 4.3, yaw, 0.4, boneCol);
          });
        }

        // 3) 6 Colossal Flaming Obsidian War-Braziers + Tattered Crimson War-Banners
        const brazN = 6;
        for (let b = 0; b < brazN; b++) {
          const a = (b / brazN) * Math.PI * 2 + 0.22;
          if (inEntrance(a, 0.24)) continue;
          const bx = cx + Math.cos(a) * (R + 0.4), bz = cz + Math.sin(a) * (R + 0.4);
          const yaw = Math.atan2(-Math.cos(a), -Math.sin(a));
          B.box('stoneDark', 2.4, 2.2, 2.4, bx, 1.1, bz, yaw, 0, 0, 0.38, obsidian);
          B.cyl('iron', 1.45, 0.95, 0.95, 6, bx, 2.65, bz, yaw, 0, 0, 0.45);
          B.cyl('emberGlow', 1.25, 1.10, 0.32, 6, bx, 3.12, bz, yaw, 0, 0, 0.5, null, false);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(bx, 3.85, bz, 2.9, flameTex, b * 1.3);
          addPool(bx - Math.cos(a) * 1.8, bz - Math.sin(a) * 1.8, 8.2, [1.0, 0.44, 0.10], 0.095, -(b + 1));
          obs.push({ x: bx, z: bz, r: 1.5 });
          // Leaning crimson war-banner beside alternating braziers
          if (!isSouthCam(a) && b % 2 === 0) {
            const px = cx + Math.cos(a + 0.14) * (R + 2.8), pz = cz + Math.sin(a + 0.14) * (R + 2.8);
            B.cyl('iron', 0.10, 0.14, 7.6, 5, px, 3.8, pz, yaw, 0.12, 0.08, 0.5);
            B.panel('banner', 1.65, 3.4, 0.08, px - Math.cos(a) * 0.4, 5.4, pz - Math.sin(a) * 0.4, yaw + 0.3, 0.10, 0, crimsonB, false);
          }
        }

        // 4) Blazing Cracked Basalt & Glowing X-Cross Molten Magma Fissure Floor Disc!
        const lavaFloorMat = new T.ShaderMaterial({
          uniforms: { uTime: U.uTime, uNight: U.uNight },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
            uniform float uTime; uniform float uNight;
            varying vec2 vUv;
            float lh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float ln(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
              return mix(mix(lh(i), lh(i + vec2(1.0, 0.0)), u.x), mix(lh(i + vec2(0.0, 1.0)), lh(i + vec2(1.0, 1.0)), u.x), u.y); }
            void main() {
              float r = length(vUv);
              if (r > 1.0) discard;
              // Cracked charred basalt paving slabs
              vec2 p = vUv * 5.8 + vec2(ln(vUv * 4.0) - 0.5, ln(vUv * 4.0 + 7.3) - 0.5) * 0.35;
              vec2 pf = fract(p), pid = floor(p);
              float slabEdge = min(min(pf.x, 1.0 - pf.x), min(pf.y, 1.0 - pf.y));
              float slab = smoothstep(0.03, 0.11, slabEdge);
              vec3 darkRock = mix(vec3(0.14, 0.13, 0.15), vec3(0.24, 0.21, 0.22), lh(pid)) * mix(0.45, 1.0, slab);
              // Iconic blazing X-cross + radial volcanic fissures + molten rim ring
              float warp = (ln(vUv * 5.5 + vec2(1.7, -2.4)) - 0.5) * 0.16;
              float diag1 = abs(vUv.x - vUv.y + warp);
              float diag2 = abs(vUv.x + vUv.y - warp * 0.9);
              float xCrack = max(smoothstep(0.095, 0.008, diag1), smoothstep(0.095, 0.008, diag2));
              float rimCrack = smoothstep(0.065, 0.01, abs(r - 0.84 + warp * 0.35)) * 0.85;
              float branch = smoothstep(0.045, 0.005, slabEdge) * smoothstep(0.50, 0.82, ln(vUv * 4.8 + 3.0)) * 0.72;
              float lava = clamp(max(max(xCrack, rimCrack), branch) * smoothstep(0.98, 0.72, r), 0.0, 1.0);
              float pulse = 0.82 + 0.18 * sin(uTime * 2.6 - r * 6.0 + ln(vUv * 6.0) * 3.0);
              vec3 molten = mix(vec3(0.95, 0.24, 0.02), vec3(1.0, 0.88, 0.36), smoothstep(0.25, 0.92, lava)) * (1.28 * pulse);
              vec3 col = mix(darkRock * mix(0.92, 0.65, uNight), molten, lava);
              // Warm heat glow bleeding onto nearby basalt edges
              col += vec3(0.65, 0.16, 0.02) * smoothstep(0.22, 0.0, min(diag1, diag2)) * (1.0 - lava) * 0.35;
              float alpha = smoothstep(1.0, 0.90, r) * 0.96;
              gl_FragColor = vec4(col, alpha);
            }`,
          transparent: true, depthWrite: false
        });
        lavaFloorMat.userData.noTerrain = true;
        floorMesh = new T.Mesh(new T.PlaneGeometry((R + 1.0) * 2, (R + 1.0) * 2).rotateX(-Math.PI / 2), lavaFloorMat);
        floorMesh.position.y = 0.045;
        floorMesh.renderOrder = 3;
        floorMesh.frustumCulled = false;

        addPool(cx, cz, 14.5, [1.0, 0.42, 0.08], 0.09, -1.0);
        fireflyZones = [[cx, 1.0, cz, R * 0.78]];

      // -----------------------------------------------------------------------
      // FLAGSHIP #3: MALAKOR — CHRONO CLOCKWORK SANCTUM (citadel)
      // -----------------------------------------------------------------------
      } else if (style === 'citadel') {
        const ivory = [1.14, 1.12, 1.16];
        const goldT = [1.08, 0.96, 0.68];
        const darkSl = [0.64, 0.68, 0.82];

        // 1) Crisp Procedural Roman-Numeral Ivory & Burnished-Gold Clockface Floor Disc!
        const cSz = low ? 256 : 512;
        const clockTex = mkCanvasTex(cSz, (ctx, S) => {
          const h = S * 0.5;
          ctx.clearRect(0, 0, S, S);
          // Outer golden gear bezel + ivory marble dial face
          ctx.beginPath(); ctx.arc(h, h, h * 0.96, 0, Math.PI * 2);
          ctx.fillStyle = '#c89b3c'; ctx.fill();
          ctx.beginPath(); ctx.arc(h, h, h * 0.88, 0, Math.PI * 2);
          const mg = ctx.createRadialGradient(h, h, h * 0.08, h, h, h * 0.88);
          mg.addColorStop(0, '#eef4ff'); mg.addColorStop(0.55, '#dcd6c6'); mg.addColorStop(1, '#b6aa92');
          ctx.fillStyle = mg; ctx.fill();
          // Engraved golden concentric rings
          ctx.strokeStyle = '#c99b38';
          [0.86, 0.64, 0.42, 0.24].forEach((rf, idx) => {
            ctx.lineWidth = Math.max(2, S * (idx === 0 || idx === 1 ? 0.014 : 0.008));
            ctx.beginPath(); ctx.arc(h, h, h * rf, 0, Math.PI * 2); ctx.stroke();
          });
          // 12 radial spokes & Roman numerals XII..XI
          const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
          ctx.fillStyle = '#8b6822';
          ctx.font = `700 ${Math.round(S * 0.072)}px Georgia, serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
            ctx.save(); ctx.translate(h, h); ctx.rotate(a + Math.PI * 0.5);
            ctx.fillText(romans[i], 0, -h * 0.74);
            ctx.restore();
            ctx.strokeStyle = 'rgba(155,116,42,0.55)'; ctx.lineWidth = Math.max(1.5, S * 0.005);
            ctx.beginPath();
            ctx.moveTo(h + Math.cos(a) * h * 0.24, h + Math.sin(a) * h * 0.24);
            ctx.lineTo(h + Math.cos(a) * h * 0.64, h + Math.sin(a) * h * 0.64);
            ctx.stroke();
          }
          // Glowing astral-cyan temporal core vortex
          const cg = ctx.createRadialGradient(h, h, 0, h, h, h * 0.23);
          cg.addColorStop(0, 'rgba(220,252,255,0.96)');
          cg.addColorStop(0.55, 'rgba(56,220,255,0.82)');
          cg.addColorStop(1, 'rgba(120,86,255,0.0)');
          ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(h, h, h * 0.23, 0, Math.PI * 2); ctx.fill();
        }, { aniso: low ? 1 : 4, clampS: true, clampT: true });
        const clockMat = new T.MeshStandardMaterial({
          map: clockTex, transparent: true, alphaTest: 0.1, roughness: 0.42, metalness: 0.32,
          emissive: 0x3894c8, emissiveMap: clockTex, emissiveIntensity: 0.34
        });
        clockMat.userData.noTerrain = true;
        floorMesh = new T.Mesh(new T.PlaneGeometry(R * 2.02, R * 2.02).rotateX(-Math.PI / 2), clockMat);
        // Sit cleanly ABOVE the thin rotating gear plinth (top y=0.05) so every Roman numeral XII..XI shines crisply!
        floorMesh.position.y = 0.085;
        floorMesh.renderOrder = 4;
        floorMesh.frustumCulled = false;

        // 2) Slowly Rotating Colossal Burnished-Gold Outer Clockwork Gear Ring (teeth protrude OUTSIDE floorMesh!)
        const gearB = new GeoBatcher(mats, 0, 0);
        const teeth = low ? 16 : 24;
        for (let t = 0; t < teeth; t++) {
          const a = (t / teeth) * Math.PI * 2;
          const gx = Math.cos(a) * (R + 1.25), gz = Math.sin(a) * (R + 1.25);
          const gyaw = Math.atan2(Math.cos(a), Math.sin(a));
          gearB.box('gold', 2.4, 0.42, 2.3, gx, 0.21, gz, gyaw, 0, 0, 0.42, goldT, false);
        }
        gearB.cyl('gold', R + 0.35, R + 0.55, 0.05, low ? 18 : 28, 0, 0.025, 0, 0, 0, 0, 0.32, goldT, false);
        const gearGrp = gearB.buildGroup('chrono_main_gear');
        gearGrp.position.set(0, 0.0, 0);
        extraMeshes.push(gearGrp);
        this._chronoGears = this._chronoGears || [];
        this._chronoGears.push({ obj: gearGrp, speed: 0.055 });

        // Secondary counter-rotating protruding bronze-gold cogwheel on the northern flank!
        if (!low) {
          const subB = new GeoBatcher(mats, 0, 0);
          const sR = 9.2;
          subB.cyl('gold', sR, sR, 0.30, 18, 0, 0.15, 0, 0, 0, 0, 0.35, [0.88, 0.72, 0.42], false);
          for (let t = 0; t < 12; t++) {
            const a = (t / 12) * Math.PI * 2;
            subB.box('gold', 1.85, 0.36, 1.75, Math.cos(a) * (sR + 0.8), 0.18, Math.sin(a) * (sR + 0.8), Math.atan2(Math.cos(a), Math.sin(a)), 0, 0, 0.4, [0.92, 0.76, 0.44], false);
          }
          const subGear = subB.buildGroup('chrono_sub_gear');
          subGear.position.set(-R * 0.72, -0.02, -R * 0.72);
          extraMeshes.push(subGear);
          this._chronoGears.push({ obj: subGear, speed: -0.11 });
        }

        // 3) 6 Towering Ivory-and-Gold Chrono Obelisk Pylons ringing the Sanctum
        for (let p = 0; p < 6; p++) {
          const a = (p / 6) * Math.PI * 2 + entryAng + Math.PI / 6; // ensures entryAng falls cleanly between two pylons!
          const px = cx + Math.cos(a) * (R + 0.3), pz = cz + Math.sin(a) * (R + 0.3);
          const pyaw = Math.atan2(-Math.cos(a), -Math.sin(a));
          const h = isSouthCam(a) ? 7.2 : 10.6;
          B.box('stone', 3.4, 0.95, 3.4, px, 0.48, pz, pyaw, 0, 0, 0.36, ivory);
          B.box('gold', 3.55, 0.24, 3.55, px, 1.02, pz, pyaw, 0, 0, 0.45, goldT, false);
          B.box('stone', 2.25, h, 2.25, px, 1.0 + h * 0.5, pz, pyaw, 0, 0, 0.32, ivory);
          // Vertical gleaming burnished-gold inlay strips on all 4 faces
          B.box('gold', 0.65, h - 0.5, 2.42, px, 1.0 + h * 0.5, pz, pyaw, 0, 0, 0.42, goldT, false);
          B.box('gold', 2.42, h - 0.5, 0.65, px, 1.0 + h * 0.5, pz, pyaw, 0, 0, 0.42, goldT, false);
          // Luminous astral-cyan conduit bands + golden pyramidal obelisk tip
          B.box('crystalGlow', 2.46, 0.36, 2.46, px, h * 0.66, pz, pyaw, 0, 0, 0.5, null, false);
          B.cone('gold', 1.62, 2.65, 4, px, 1.0 + h + 1.32, pz, pyaw + Math.PI * 0.25, 0.42, goldT);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(px, h * 0.72, pz, 2.6, cyanTex, p * 1.1);
          addPool(px - Math.cos(a) * 2.2, pz - Math.sin(a) * 2.2, 7.6, [0.24, 0.86, 1.0], 0.095, -(p + 1));
          obs.push({ x: px, z: pz, r: 1.85 });
        }

        // 4) Crackling Astral-Cyan Chrono Lightning Arc Ring connecting obelisk to obelisk overhead!
        const arcMat = new T.ShaderMaterial({
          uniforms: { uTime: U.uTime },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
            uniform float uTime;
            varying vec2 vUv;
            void main() {
              float x = vUv.x * 6.28318;
              float bolt1 = 0.5 + 0.24 * sin(x * 6.0 - uTime * 7.5) + 0.13 * sin(x * 19.0 + uTime * 13.0) + 0.06 * sin(x * 37.0 - uTime * 21.0);
              float bolt2 = 0.5 + 0.20 * sin(x * 9.0 + uTime * 6.2) - 0.11 * sin(x * 23.0 - uTime * 15.0);
              float d1 = abs(vUv.y - bolt1);
              float d2 = abs(vUv.y - bolt2);
              float core = smoothstep(0.055, 0.0, d1) + smoothstep(0.045, 0.0, d2) * 0.75;
              float halo = smoothstep(0.28, 0.0, d1) * 0.55 + smoothstep(0.22, 0.0, d2) * 0.42;
              float a = clamp(core + halo, 0.0, 0.95);
              if (a < 0.02) discard;
              vec3 col = mix(vec3(0.22, 0.68, 1.0), vec3(0.86, 0.98, 1.0), clamp(core, 0.0, 1.0));
              gl_FragColor = vec4(col * 1.45, a);
            }`,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
        });
        arcMat.userData.noTerrain = true;
        const arcRing = new T.Mesh(new T.CylinderGeometry(R + 0.1, R + 0.1, 2.35, low ? 32 : 56, 1, true), arcMat);
        arcRing.position.y = 6.2;
        arcRing.renderOrder = 14;
        arcRing.frustumCulled = false;
        extraMeshes.push(arcRing);

        addPool(cx, cz, 12.0, [0.28, 0.88, 1.0], 0.095, -9.0);
        fairyZones = [[cx, 1.2, cz, R * 0.7]];

      // -----------------------------------------------------------------------
      // COHESIVE THEMED SETPIECE RINGS FOR ALL OTHER 7 BIOME BOSS / WORLD-BOSS ARENAS
      // -----------------------------------------------------------------------
      } else {
        const cfgMap = {
          whisperwood: { mat: 'stone', tint: [0.74, 0.88, 0.70], topMat: 'timber', glow: 'windowGlow', pool: [0.35, 0.95, 0.55], h: 6.4, count: 10, kind: 'henge' },
          catacombs:   { mat: 'stoneDark', tint: [0.64, 0.68, 0.78], topMat: 'iron', glow: 'crystalGlow', pool: [0.24, 0.90, 0.82], h: 7.4, count: 10, kind: 'gothic' },
          badlands:    { mat: 'stone', tint: [1.14, 0.82, 0.56], topMat: 'banner', glow: 'emberGlow', pool: [1.0, 0.52, 0.14], h: 6.8, count: 10, kind: 'sandstone' },
          frostpeak:   { mat: 'stone', tint: [0.84, 0.92, 1.05], topMat: 'crystalGlow', glow: 'crystalGlow', pool: [0.38, 0.86, 1.0], h: 8.2, count: 10, kind: 'glacial' },
          breach:      { mat: 'stoneDark', tint: [0.62, 0.72, 0.96], topMat: 'crystalGlow', glow: 'crystalGlow', pool: [0.24, 0.92, 1.0], h: 8.6, count: 8, kind: 'aether' }
        };
        const c = cfgMap[style] || cfgMap.catacombs;
        const n = low ? Math.max(6, c.count - 2) : c.count;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2 + entryAng + Math.PI / n;
          if (inEntrance(a, 0.24)) continue;
          const px = cx + Math.cos(a) * (R + 1.0), pz = cz + Math.sin(a) * (R + 1.0);
          const pyaw = Math.atan2(-Math.cos(a), -Math.sin(a));
          const h = isSouthCam(a) ? c.h * 0.62 : c.h * (0.85 + (k % 3) * 0.16);
          if (c.kind === 'glacial') {
            // Jagged frost-cyan ice spires paired with snow-capped granite monoliths
            B.box('stone', 2.4, h * 0.72, 2.2, px, h * 0.36, pz, pyaw, 0, 0, 0.34, c.tint);
            B.box('snow', 2.6, 0.38, 2.4, px, h * 0.74, pz, pyaw, 0, 0, 0.4, null, false);
            B.cone('crystalGlow', 1.35, h * 1.08, 5, px + Math.cos(a) * 1.1, h * 0.54, pz + Math.sin(a) * 1.1, pyaw + 0.4, 0.45, [0.76, 0.96, 1.1]);
          } else if (c.kind === 'aether') {
            B.box('stoneDark', 2.2, h, 2.0, px, h * 0.5, pz, pyaw, 0, 0, 0.35, c.tint);
            B.box('crystalGlow', 2.34, 0.28, 2.14, px, h * 0.65, pz, pyaw, 0, 0, 0.5, null, false);
            B.cone('crystalGlow', 0.85, 2.1, 5, px, h + 1.05, pz, pyaw, 0.5);
          } else if (c.kind === 'sandstone') {
            B.box('stone', 2.5, h, 2.1, px, h * 0.5, pz, pyaw, 0, 0, 0.32, c.tint);
            B.box('stoneDark', 2.75, 0.42, 2.35, px, h + 0.21, pz, pyaw, 0, 0, 0.36, [0.95, 0.72, 0.48], false);
            if (k % 2 === 0 && !isSouthCam(a)) {
              B.panel('banner', 1.5, 3.0, 0.08, px - Math.cos(a) * 1.2, h * 0.68, pz - Math.sin(a) * 1.2, pyaw, 0, 0, [1.35, 0.32, 0.24], false);
            }
          } else {
            // Gothic catacombs / Druidic whisperwood henge monoliths + braziers
            B.box(c.mat, 2.3, h, 2.1, px, h * 0.5, pz, pyaw, 0, 0, 0.34, c.tint);
            B.box('stoneDark', 2.6, 0.42, 2.4, px, h + 0.21, pz, pyaw, 0, 0, 0.38, c.tint, false);
            if (c.kind === 'gothic') B.cone('iron', 0.42, 1.5, 4, px, h + 1.15, pz, pyaw + Math.PI * 0.25, 0.5);
          }
          if (k % 2 === 0) {
            const fx = px - Math.cos(a) * 1.9, fz = pz - Math.sin(a) * 1.9;
            B.box('stoneDark', 1.2, 1.1, 1.2, fx, 0.55, fz, pyaw, 0, 0, 0.4);
            B.cyl(c.glow, 0.55, 0.45, 0.22, 6, fx, 1.18, fz, 0, 0, 0, 0.5, null, false);
            if (this.addFlameGlowSprite) this.addFlameGlowSprite(fx, 1.65, fz, 2.1, c.glow === 'emberGlow' ? flameTex : cyanTex, k);
            addPool(fx, fz, 6.8, c.pool, 0.09, -(k + 1));
          }
          obs.push({ x: px, z: pz, r: 1.5 });
        }
        // Subtle thematic floor ring
        const genMat = new T.ShaderMaterial({
          uniforms: { uTime: U.uTime, uCol: { value: new T.Color(c.pool[0], c.pool[1], c.pool[2]) } },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
            uniform float uTime; uniform vec3 uCol; varying vec2 vUv;
            void main() {
              float r = length(vUv); if (r > 1.0) discard;
              float ring = smoothstep(0.032, 0.0, abs(r - 0.90)) + smoothstep(0.024, 0.0, abs(r - 0.52)) * 0.65;
              float ang = atan(vUv.y, vUv.x);
              float ticks = smoothstep(0.88, 0.98, cos(ang * 12.0 - uTime * 0.35)) * smoothstep(0.54, 0.58, r) * smoothstep(0.88, 0.84, r);
              float a = clamp((ring + ticks * 0.7) * (0.48 + 0.14 * sin(uTime * 2.0)), 0.0, 0.78);
              if (a < 0.015) discard;
              gl_FragColor = vec4(uCol * 1.15, a);
            }`,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
        });
        genMat.userData.noTerrain = true;
        floorMesh = new T.Mesh(new T.PlaneGeometry(R * 2.0, R * 2.0).rotateX(-Math.PI / 2), genMat);
        floorMesh.position.y = 0.05;
        floorMesh.renderOrder = 3;
        floorMesh.frustumCulled = false;
      }

      const grp = B.buildGroup('boss_arena_' + z.id + (isWorldBoss ? '_wb' : ''));
      if (floorMesh) grp.add(floorMesh);
      extraMeshes.forEach((m) => grp.add(m));
      const poolMesh = buildLightPoolMesh(this, cx, cz, pools);
      if (poolMesh) grp.add(poolMesh);
      if (fairyZones || fireflyZones) {
        const atmoPts = buildAtmoPoints(this, cx, cz, null, fireflyZones, low, fairyZones);
        if (atmoPts) grp.add(atmoPts);
      }
      const px = this.player ? this.player.pos.x : 0;
      const pz = this.player ? this.player.pos.z : 0;
      grp.visible = ((cx - px) * (cx - px) + (cz - pz) * (cz - pz)) <= 12100;
      this.scene.add(grp);
      this.worldProps.push(grp);
      return true;
    },

    updateArchAtmosphere(dt) {
      const step = Math.min(0.1, dt || 0.016);
      const U = this._archAtmoU;
      if (U) {
        U.uTime.value += step;
        U.uNight.value = this.nightFactor !== undefined ? this.nightFactor : 0.25;
      }
      if (this._archMats && this._archMats.windowGlow) {
        this._archMats.windowGlow.emissiveIntensity = 0.14 + 0.86 * (this.nightFactor || 0);
      }
      if (this._windmillSails) {
        this._windmillSails.rotation.z -= step * 0.34;
      }
      if (this._chronoGears) {
        for (let i = 0; i < this._chronoGears.length; i++) {
          const g = this._chronoGears[i];
          const ax = g.axis || 'y';
          g.obj.rotation[ax] += step * g.speed;
        }
      }
    },

    // Keep backward-compatible alias
    buildFrontierOutpost(z, glowTex, blueTex) {
      return this.buildZoneOutpost(z, glowTex, blueTex);
    },

    // =========================================================================
    // 7. Wave 2 Phase 1 — Lazy 195m Biome Roadside Dressing & Landmarks
    //    Zones 1–3: Whisperwood Forest, Bestiary Catacombs, Scorched Badlands
    //    Zero boot-time GPU allocation; compact ~90m chunks centered on each
    //    landmark so worldProps 110m culling keeps silhouettes seamless.
    // =========================================================================
    _traceZoneRoadPath(wg, startPt, endPt) {
      if (!wg || !wg.segments || !wg.segments.length || !startPt || !endPt) return null;
      const segs = wg.segments;
      const used = new Set();
      const raw = [];
      let cur = [startPt[0], startPt[1]];
      for (let step = 0; step < 400; step++) {
        let bestI = -1, bestFlip = false, bestScore = 1e9;
        for (let i = 0; i < segs.length; i++) {
          if (used.has(i)) continue;
          const s = segs[i];
          const da = Math.hypot(s.ax - cur[0], s.az - cur[1]);
          const db = Math.hypot(s.bx - cur[0], s.bz - cur[1]);
          if (da < 12) {
            const sc = da + Math.hypot(s.bx - endPt[0], s.bz - endPt[1]) * 0.05;
            if (sc < bestScore) { bestScore = sc; bestI = i; bestFlip = false; }
          }
          if (db < 12) {
            const sc = db + Math.hypot(s.ax - endPt[0], s.az - endPt[1]) * 0.05;
            if (sc < bestScore) { bestScore = sc; bestI = i; bestFlip = true; }
          }
        }
        if (bestI < 0) break;
        used.add(bestI);
        const s = segs[bestI];
        const p0 = bestFlip ? [s.bx, s.bz] : [s.ax, s.az];
        const p1 = bestFlip ? [s.ax, s.az] : [s.bx, s.bz];
        if (!raw.length) raw.push({ x: p0[0], z: p0[1], dist: 0 });
        const prev = raw[raw.length - 1];
        const d = Math.hypot(p1[0] - prev.x, p1[1] - prev.z);
        raw.push({ x: p1[0], z: p1[1], dist: prev.dist + d });
        cur = p1;
        if (Math.hypot(cur[0] - endPt[0], cur[1] - endPt[1]) < 25) break;
      }
      return raw.length >= 2 ? raw : null;
    },

    _sampleRoadPath(path, distTarget) {
      if (!path || path.length < 2) return null;
      const total = path[path.length - 1].dist;
      const dClamped = Math.max(0, Math.min(total, distTarget));
      for (let i = 1; i < path.length; i++) {
        if (path[i].dist >= dClamped || i === path.length - 1) {
          const a = path[i - 1], b = path[i];
          const segL = Math.max(0.001, b.dist - a.dist);
          const t = Math.max(0, Math.min(1, (dClamped - a.dist) / segL));
          const x = a.x + (b.x - a.x) * t;
          const z = a.z + (b.z - a.z) * t;
          const vx = b.x - a.x, vz = b.z - a.z;
          const len = Math.hypot(vx, vz) || 1;
          const tx = vx / len, tz = vz / len;
          return { x, z, tx, tz, nx: tz, nz: -tx, ang: Math.atan2(tx, tz) };
        }
      }
      return null;
    },

    registerLazyZoneRoads(z, glowTex, blueTex) {
      if (!z || !this.worldGen) return false;
      const supported = z.id === 'whisperwood' || z.id === 'catacombs' || z.id === 'badlands'
        || z.id === 'frostpeak' || z.id === 'breach' || z.id === 'infernal' || z.id === 'citadel';
      if (!supported) return false;
      const wg = this.worldGen;
      const bossPath = this._traceZoneRoadPath(wg, z.center, z.bossPos);
      if (!bossPath) return false;
      this._lazyRoadChunks = this._lazyRoadChunks || [];
      this._landmarkTargets = this._landmarkTargets || {};

      const addChunk = (id, key, path, anchorDist, dMin, dMax, landmarkSpec) => {
        const anchor = this._sampleRoadPath(path, anchorDist);
        if (!anchor) return;
        let cx = anchor.x, cz = anchor.z;
        if (landmarkSpec && landmarkSpec.sideOff) {
          cx += anchor.nx * landmarkSpec.sideOff;
          cz += anchor.nz * landmarkSpec.sideOff;
        }
        const rec = {
          id, key, zoneId: z.id, path, anchorDist, anchor, dMin, dMax,
          cx, cz, landmarkSpec, glowTex, blueTex, built: false
        };
        this._lazyRoadChunks.push(rec);
        if (key) {
          this._landmarkTargets[key] = {
            x: anchor.x, z: anchor.z, cx, cz,
            tx: anchor.tx, tz: anchor.tz, nx: anchor.nx, nz: anchor.nz, ang: anchor.ang,
            sideOff: landmarkSpec ? (landmarkSpec.sideOff || 0) : 0,
            kind: landmarkSpec ? landmarkSpec.kind : 'road'
          };
        }
        const px = this.player ? this.player.pos.x : 0;
        const pz = this.player ? this.player.pos.z : 0;
        if (Math.hypot(cx - px, cz - pz) <= 195) {
          rec.built = true;
          this.buildZoneRoadChunk(rec);
        }
      };

      if (z.id === 'whisperwood') {
        addChunk('road_ww_gate', 'whisperwood_gate', bossPath, 75, 48, 138, { kind: 'ww_gate', dist: 75, sideOff: 0, signDist: 52 });
        addChunk('road_ww_mid', null, bossPath, 210, 165, 255, null);
        addChunk('road_ww_shrine', 'whisperwood_shrine', bossPath, 340, 285, 405, { kind: 'ww_shrine', dist: 340, sideOff: 13.8 });
        addChunk('road_ww_approach', null, bossPath, 495, 445, 555, null);
      } else if (z.id === 'catacombs') {
        addChunk('road_cat_gate', 'catacombs_gate', bossPath, 75, 48, 138, { kind: 'cat_gate', dist: 75, sideOff: 0, signDist: 52 });
        addChunk('road_cat_shrine', 'catacombs_shrine', bossPath, 260, 185, 335, { kind: 'cat_shrine', dist: 260, sideOff: -13.8 });
        addChunk('road_cat_mid', null, bossPath, 430, 375, 490, null);
        addChunk('road_cat_approach', null, bossPath, 560, 520, 610, null);
      } else if (z.id === 'badlands') {
        addChunk('road_bad_aqueduct', 'badlands_aqueduct', bossPath, 130, 50, 195, { kind: 'bad_aqueduct', dist: 130, sideOff: 0, signDist: 54 });
        addChunk('road_bad_mid', null, bossPath, 255, 225, 295, null);
        addChunk('road_bad_obelisk', 'badlands_obelisk', bossPath, 360, 315, 425, { kind: 'bad_obelisk', dist: 360, sideOff: 13.0 });
        addChunk('road_bad_approach', null, bossPath, 540, 470, 615, null);
        if (z.worldBossPos) {
          const wbPath = this._traceZoneRoadPath(wg, z.center, z.worldBossPos);
          if (wbPath) {
            addChunk('road_bad_wb_entry', null, wbPath, 105, 52, 165, { kind: 'wb_sign', dist: 56, sideOff: 0, signDist: 56 });
          }
        }
      } else if (z.id === 'frostpeak') {
        addChunk('road_fp_bridge', 'frostpeak_bridge', bossPath, 75, 48, 138, { kind: 'fp_bridge', dist: 75, sideOff: 0, signDist: 52 });
        addChunk('road_fp_cairn', 'frostpeak_cairn', bossPath, 190, 155, 255, { kind: 'fp_cairn', dist: 190, sideOff: 13.5 });
        addChunk('road_fp_mid', null, bossPath, 345, 290, 415, null);
        addChunk('road_fp_approach', null, bossPath, 525, 460, 600, null);
        if (z.worldBossPos) {
          const wbPath = this._traceZoneRoadPath(wg, z.center, z.worldBossPos);
          if (wbPath) addChunk('road_fp_wb_entry', null, wbPath, 105, 52, 165, { kind: 'wb_sign', dist: 56, sideOff: 0, signDist: 56 });
        }
      } else if (z.id === 'breach') {
        addChunk('road_br_gate', 'breach_gate', bossPath, 75, 48, 138, { kind: 'br_gate', dist: 75, sideOff: 0, signDist: 52 });
        addChunk('road_br_mid', null, bossPath, 200, 165, 245, null);
        addChunk('road_br_relay', 'breach_relay', bossPath, 320, 270, 385, { kind: 'br_relay', dist: 320, sideOff: -13.5 });
        addChunk('road_br_approach', null, bossPath, 495, 430, 555, null);
      } else if (z.id === 'infernal') {
        addChunk('road_inf_gate', 'infernal_gate', bossPath, 75, 48, 138, { kind: 'inf_gate', dist: 75, sideOff: 0, signDist: 52 });
        addChunk('road_inf_mid1', null, bossPath, 220, 170, 275, null);
        addChunk('road_inf_mid2', null, bossPath, 350, 305, 405, null);
        addChunk('road_inf_blade', 'infernal_blade', bossPath, 470, 430, 575, { kind: 'inf_blade', dist: 470, sideOff: -12.5 });
        if (z.worldBossPos) {
          const wbPath = this._traceZoneRoadPath(wg, z.center, z.worldBossPos);
          if (wbPath) addChunk('road_inf_wb_entry', null, wbPath, 105, 52, 165, { kind: 'wb_sign', dist: 56, sideOff: 0, signDist: 56 });
        }
      } else if (z.id === 'citadel') {
        addChunk('road_cit_arch', 'citadel_arch', bossPath, 75, 48, 138, { kind: 'cit_arch', dist: 75, sideOff: 0, signDist: 52 });
        addChunk('road_cit_orrery', 'citadel_orrery', bossPath, 230, 170, 305, { kind: 'cit_orrery', dist: 230, sideOff: 12.5 });
        addChunk('road_cit_mid', null, bossPath, 405, 345, 470, null);
        addChunk('road_cit_approach', null, bossPath, 565, 505, 625, null);
      }
      return true;
    },

    getZoneLandmarkTarget(key) {
      return (this._landmarkTargets && this._landmarkTargets[key]) || null;
    },

    buildZoneRoadChunk(rec) {
      if (!rec || !this.scene) return false;
      const low = isLowTier(this);
      const mats = buildSharedMaterials(this);
      const wg = this.worldGen || (window.ChronoWorld && window.ChronoWorld.sharedWorld());
      if (!this.worldObstacles) this.worldObstacles = [];
      if (!this.worldProps) this.worldProps = [];
      const obs = this.worldObstacles;
      const zid = rec.zoneId;
      const glowTex = rec.glowTex || this._warmFlameTex || (this._warmFlameTex = this.createGlowSpriteTex('rgba(255, 225, 130, 0.95)', 'rgba(255, 105, 25, 0.42)'));
      const blueTex = rec.blueTex || this._cyanGlowTex || (this._cyanGlowTex = this.createGlowSpriteTex('#b8fff7', 'rgba(32,216,196,0.45)'));
      const lanternTex = this._lanternHaloTex || (this._lanternHaloTex = this.createGlowSpriteTex('rgba(255, 224, 138, 0.78)', 'rgba(255, 148, 42, 0.0)'));

      const B = new GeoBatcher(mats, rec.cx, rec.cz);
      const extraMeshes = [];
      const pools = [];
      const addPool = (x, z, r, col, y, phase) => {
        const hy = wg ? wg.terrainHeight(x, z) : 0;
        pools.push({ x, z, r, col, y: hy + (y || 0.09), phase: phase !== undefined ? phase : (pools.length * 0.47 + 0.3) });
      };
      const fireflyZones = [];
      const fairyZones = [];
      const WARM_AMBER = [1.0, 0.60, 0.20];
      const EMERALD_CYAN = [0.22, 0.95, 0.72];
      const SPECTRAL_TEAL = [0.22, 0.92, 0.98];
      const SOLAR_FIRE = [1.0, 0.54, 0.14];
      const FROST_CYAN = [0.36, 0.92, 1.0];
      const INFERNAL_MAGMA = [1.0, 0.36, 0.08];
      const CHRONO_GOLD = [1.0, 0.80, 0.30];

      // ---- Biome roadside prop helpers ----
      const addBiomeLamp = (pt, side, k) => {
        const off = 6.35;
        const lx = pt.x + pt.nx * side * off;
        const lz = pt.z + pt.nz * side * off;
        const armYaw = side < 0 ? pt.ang : (pt.ang + Math.PI);
        const dx = Math.cos(armYaw), dz = -Math.sin(armYaw);
        if (zid === 'whisperwood') {
          const moss = [0.76, 0.92, 0.74];
          B.cyl('stoneDark', 0.36, 0.48, 0.46, 6, lx, 0.23, lz, pt.ang, 0, 0, 0.42, moss);
          B.box('timber', 0.24, 3.25, 0.24, lx, 1.85, lz, pt.ang, 0.02, -0.02, 0.45, [0.78, 0.72, 0.62]);
          B.box('iron', 0.92, 0.12, 0.14, lx + dx * 0.38, 3.35, lz + dz * 0.38, armYaw, 0, 0, 0.5, null, false);
          B.panel('windowGlow', 0.36, 0.48, 0.36, lx + dx * 0.72, 3.00, lz + dz * 0.72, armYaw, 0, 0);
          B.cone('iron', 0.34, 0.24, 4, lx + dx * 0.72, 3.34, lz + dz * 0.72, armYaw + Math.PI * 0.25, 0.5);
          if (!low) B.dome('fairyCap', 0.26, 1.0, 0.65, 1.0, 6, lx - dx * 0.35, 0.28, lz - dz * 0.35, k, 0, 0, [0.82, 0.95, 1.0], false);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx + dx * 0.72, 3.00, lz + dz * 0.72, 1.25, lanternTex, k * 1.3 + 0.5);
          addPool(lx - pt.nx * side * 0.9, lz - pt.nz * side * 0.9, 5.6, WARM_AMBER);
        } else if (zid === 'catacombs') {
          const crypt = [0.68, 0.72, 0.80];
          B.box('stoneDark', 0.86, 0.42, 0.86, lx, 0.21, lz, pt.ang, 0, 0, 0.42, crypt);
          B.cyl('slate', 0.26, 0.38, 1.85, 6, lx, 1.32, lz, pt.ang, 0, 0, 0.44, [0.78, 0.82, 0.92]);
          B.cyl('iron', 0.54, 0.34, 0.42, 6, lx, 2.38, lz, pt.ang, 0, 0, 0.5, null, false);
          B.cone('crystalGlow', 0.32, 0.88, 6, lx, 2.86, lz, pt.ang + 0.4, 0.5, [0.85, 1.0, 1.0]);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 2.95, lz, 1.65, blueTex, k * 1.1 + 0.4);
          addPool(lx - pt.nx * side * 0.85, lz - pt.nz * side * 0.85, 5.8, SPECTRAL_TEAL);
        } else if (zid === 'frostpeak') {
          const iceSt = [0.88, 0.95, 1.06];
          B.box('stone', 0.96, 0.46, 0.96, lx, 0.23, lz, pt.ang, 0, 0, 0.38, iceSt);
          B.box('stone', 0.62, 1.95, 0.62, lx, 1.42, lz, pt.ang, 0, 0, 0.36, iceSt);
          B.box('snow', 0.78, 0.22, 0.78, lx, 2.46, lz, pt.ang, 0, 0, 0.45, null, false);
          B.cone('crystalGlow', 0.38, 1.15, 6, lx, 3.05, lz, pt.ang + 0.3, 0.5, [0.85, 0.98, 1.0]);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 3.15, lz, 1.75, blueTex, k * 1.2 + 0.3);
          addPool(lx - pt.nx * side * 0.9, lz - pt.nz * side * 0.9, 5.8, FROST_CYAN);
        } else if (zid === 'breach') {
          const steel = [0.68, 0.76, 0.92];
          B.cyl('iron', 0.46, 0.62, 0.44, 6, lx, 0.22, lz, pt.ang, 0, 0, 0.48);
          B.box('slate', 0.44, 2.65, 0.44, lx, 1.72, lz, pt.ang, 0, side * 0.08, 0.44, steel);
          B.panel('crystalGlow', 0.14, 1.65, 0.48, lx, 1.72, lz, pt.ang, 0, side * 0.08);
          B.box('gold', 0.54, 0.14, 0.54, lx, 3.02, lz, pt.ang, 0, 0, 0.5, null, false);
          B.cone('crystalGlow', 0.30, 0.72, 6, lx, 3.55, lz, pt.ang, 0.5);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 3.55, lz, 1.80, blueTex, k * 1.3 + 0.4);
          addPool(lx - pt.nx * side * 0.9, lz - pt.nz * side * 0.9, 6.2, SPECTRAL_TEAL);
        } else if (zid === 'infernal') {
          const obsT = [0.46, 0.40, 0.42];
          B.box('stoneDark', 1.02, 0.48, 1.02, lx, 0.24, lz, pt.ang, 0, 0, 0.44, obsT);
          B.cyl('stoneDark', 0.36, 0.52, 2.05, 6, lx, 1.48, lz, pt.ang, 0, 0, 0.42, obsT);
          B.cyl('emberGlow', 0.42, 0.42, 0.16, 6, lx, 2.15, lz, pt.ang, 0, 0, 0.5, null, false);
          B.cyl('iron', 0.64, 0.40, 0.46, 6, lx, 2.72, lz, pt.ang, 0, 0, 0.5, null, false);
          B.dome('emberGlow', 0.48, 1.0, 0.85, 1.0, 6, lx, 2.98, lz, k, 0, 0, null, false);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 3.20, lz, 2.10, glowTex, k * 1.5 + 0.2);
          addPool(lx - pt.nx * side * 0.9, lz - pt.nz * side * 0.9, 6.4, INFERNAL_MAGMA);
        } else if (zid === 'citadel') {
          const ivory = [1.08, 1.04, 0.94];
          B.box('stone', 0.96, 0.46, 0.96, lx, 0.23, lz, pt.ang, 0, 0, 0.34, ivory);
          B.cyl('stone', 0.30, 0.40, 2.45, 8, lx, 1.66, lz, pt.ang, 0, 0, 0.32, ivory);
          B.cyl('gold', 0.42, 0.42, 0.18, 8, lx, 2.94, lz, pt.ang, 0, 0, 0.5, null, false);
          B.panel('windowGlow', 0.40, 0.54, 0.40, lx, 3.34, lz, pt.ang + 0.4, 0, 0);
          B.cone('gold', 0.38, 0.44, 4, lx, 3.82, lz, pt.ang + Math.PI * 0.25, 0.5);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 3.38, lz, 1.65, lanternTex, k * 1.1 + 0.6);
          addPool(lx - pt.nx * side * 0.9, lz - pt.nz * side * 0.9, 6.0, CHRONO_GOLD);
        } else {
          // Scorched Badlands: Carved sandstone war-brazier pillar + crimson pennant
          const sand = [1.26, 1.00, 0.70];
          const ochre = [1.10, 0.78, 0.46];
          B.box('stone', 0.94, 0.44, 0.94, lx, 0.22, lz, pt.ang, 0, 0, 0.40, ochre);
          B.cyl('stone', 0.34, 0.46, 2.15, 6, lx, 1.48, lz, pt.ang, 0, 0, 0.36, sand);
          B.cyl('gold', 0.40, 0.40, 0.14, 6, lx, 2.48, lz, pt.ang, 0, 0, 0.5, null, false);
          B.cyl('iron', 0.56, 0.36, 0.42, 6, lx, 2.74, lz, pt.ang, 0, 0, 0.5, null, false);
          B.dome('emberGlow', 0.42, 1.0, 0.75, 1.0, 6, lx, 2.96, lz, k, 0, 0, null, false);
          if (!low) {
            const px = lx - dx * 0.46, pz = lz - dz * 0.46;
            B.box('timber', 0.10, 2.65, 0.10, px, 1.95, pz, pt.ang, 0, 0, 0.45, [0.88, 0.70, 0.52]);
            B.panel('canvasCrimson', 0.08, 1.25, 0.62, px - dx * 0.18, 2.62, pz - dz * 0.18, pt.ang + 0.12, 0, 0);
          }
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 3.15, lz, 1.85, glowTex, k * 1.4 + 0.2);
          addPool(lx - pt.nx * side * 0.9, lz - pt.nz * side * 0.9, 6.0, SOLAR_FIRE);
        }
        obs.push({ x: lx, z: lz, r: 0.55 });
      };

      const addBiomeWaystone = (pt, side) => {
        const off = 6.85;
        const wx = pt.x + pt.nx * side * off;
        const wz = pt.z + pt.nz * side * off;
        if (zid === 'whisperwood') {
          const moss = [0.82, 0.95, 0.80];
          B.cyl('stoneDark', 0.56, 0.72, 0.38, 6, wx, 0.19, wz, pt.ang, 0, 0, 0.42, moss);
          B.box('stone', 0.62, 1.72, 0.44, wx, 1.18, wz, pt.ang + 0.15, 0, 0.04, 0.36, moss);
          B.cone('stone', 0.42, 0.52, 4, wx, 2.26, wz, pt.ang + 0.92, 0.4, moss);
          B.panel('crystalGlow', 0.14, 0.86, 0.48, wx, 1.22, wz, pt.ang + 0.15, 0, 0);
        } else if (zid === 'catacombs') {
          const crypt = [0.72, 0.76, 0.84];
          B.box('stoneDark', 0.88, 0.36, 0.68, wx, 0.18, wz, pt.ang, 0, 0, 0.42, crypt);
          B.box('slate', 0.68, 1.56, 0.32, wx, 1.08, wz, pt.ang, 0, 0, 0.44, crypt);
          B.cone('slate', 0.46, 0.62, 4, wx, 2.15, wz, pt.ang + Math.PI * 0.25, 0.45, crypt);
          B.box('iron', 0.10, 0.52, 0.10, wx, 2.66, wz, pt.ang, 0, 0, 0.5, null, false);
          B.box('iron', 0.38, 0.08, 0.08, wx, 2.74, wz, pt.ang, 0, 0, 0.5, null, false);
        } else if (zid === 'frostpeak') {
          const iceSt = [0.88, 0.95, 1.06];
          B.box('stone', 0.92, 0.40, 0.92, wx, 0.20, wz, pt.ang, 0, 0, 0.38, iceSt);
          B.box('stone', 0.64, 1.62, 0.52, wx, 1.16, wz, pt.ang, 0, 0, 0.36, iceSt);
          B.box('snow', 0.74, 0.24, 0.62, wx, 2.06, wz, pt.ang, 0, 0, 0.44, null, false);
          B.cone('crystalGlow', 0.24, 0.82, 5, wx + 0.34, 0.95, wz, pt.ang, 0.5);
        } else if (zid === 'breach') {
          B.box('iron', 0.88, 0.36, 0.88, wx, 0.18, wz, pt.ang, 0, 0, 0.48);
          B.cyl('slate', 0.26, 0.42, 1.85, 4, wx, 1.28, wz, pt.ang + Math.PI * 0.25, 0, 0, 0.44, [0.70, 0.78, 0.94]);
          B.panel('crystalGlow', 0.14, 1.15, 0.48, wx, 1.28, wz, pt.ang, 0, 0);
        } else if (zid === 'infernal') {
          const obsT = [0.46, 0.40, 0.42];
          B.cyl('stoneDark', 0.42, 0.68, 2.15, 5, wx, 1.05, wz, pt.ang, 0.06, 0.08, 0.42, obsT);
          B.panel('emberGlow', 0.16, 1.15, 0.56, wx, 1.15, wz, pt.ang, 0, 0);
        } else if (zid === 'citadel') {
          const ivory = [1.08, 1.04, 0.94];
          B.box('stone', 0.92, 0.38, 0.92, wx, 0.19, wz, pt.ang, 0, 0, 0.34, ivory);
          B.box('stone', 0.60, 1.72, 0.60, wx, 1.20, wz, pt.ang, 0, 0, 0.32, ivory);
          B.box('gold', 0.68, 0.14, 0.68, wx, 1.82, wz, pt.ang, 0, 0, 0.5, null, false);
          B.cone('gold', 0.42, 0.58, 4, wx, 2.38, wz, pt.ang + Math.PI * 0.25, 0.5);
        } else {
          const sand = [1.26, 1.00, 0.70];
          const ochre = [1.08, 0.78, 0.48];
          B.box('stone', 0.96, 0.38, 0.96, wx, 0.19, wz, pt.ang, 0, 0, 0.38, ochre);
          B.box('stone', 0.62, 1.68, 0.62, wx, 1.18, wz, pt.ang, 0, 0, 0.34, sand);
          B.box('gold', 0.68, 0.12, 0.68, wx, 1.72, wz, pt.ang, 0, 0, 0.5, null, false);
          B.cone('stone', 0.44, 0.54, 4, wx, 2.28, wz, pt.ang + Math.PI * 0.25, 0.4, sand);
        }
        obs.push({ x: wx, z: wz, r: 0.62 });
      };

      const addBiomeSign = (pt, side) => {
        const sx = pt.x + pt.nx * side * 6.0;
        const sz = pt.z + pt.nz * side * 6.0;
        addCrossroadsSignpost(B, obs, sx, sz, pt.ang + 0.18);
      };

      // ---- 1. Road lamps & waystones along this chunk's road span ----
      const lm = rec.landmarkSpec;
      const gateKinds = { ww_gate: 1, cat_gate: 1, bad_aqueduct: 1, fp_bridge: 1, br_gate: 1, inf_gate: 1, cit_arch: 1 };
      const gateClearDist = (lm && gateKinds[lm.kind]) ? lm.dist : -999;
      if (lm && lm.signDist) {
        const sp = this._sampleRoadPath(rec.path, lm.signDist);
        if (sp) addBiomeSign(sp, -1);
      }
      const lampStep = low ? 54 : 44;
      let lampIdx = 0;
      for (let d = rec.dMin; d <= rec.dMax; d += lampStep, lampIdx++) {
        if (Math.abs(d - gateClearDist) < 22) continue;
        if (lm && lm.signDist && Math.abs(d - lm.signDist) < 10) continue;
        const pt = this._sampleRoadPath(rec.path, d);
        if (!pt) continue;
        const side = (lampIdx % 2 === 0) ? 1 : -1;
        addBiomeLamp(pt, side, lampIdx);
        if (!low && lampIdx % 2 === 1) {
          addBiomeWaystone(pt, -side);
        }
      }

      // ---- 2. Handcrafted Biome Setpiece Landmarks ----
      if (lm && lm.kind === 'ww_gate') {
        // WHISPERWOOD LANDMARK #1: Mossy Druidic Stone Gateway (straddling Boss Road)
        const pt = this._sampleRoadPath(rec.path, lm.dist);
        const cx = pt.x, cz = pt.z, yaw = pt.ang;
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const mossy = [0.76, 0.92, 0.72];
        const warmSt = [0.90, 0.94, 0.84];
        const mossLeaf = [0.52, 0.82, 0.44];
        const halfSpan = 6.35;

        [-1, 1].forEach((side) => {
          const [px, pz] = toW(side * halfSpan, 0);
          // Stepped splayed megalith pier base
          B.box('stoneDark', 3.4, 0.85, 3.2, px, 0.42, pz, yaw, 0, 0, 0.36, mossy);
          B.box('stone', 2.45, 5.85, 2.35, px, 3.65, pz, yaw, 0, 0, 0.34, warmSt);
          // Front & back buttress shoulders
          [-1, 1].forEach((fb) => {
            const [bx, bz] = toW(side * halfSpan, fb * 1.48);
            B.box('stoneDark', 1.42, 3.15, 0.92, bx, 1.58, bz, yaw, fb * 0.14, 0, 0.38, mossy);
          });
          // Carved glowing emerald-cyan rune inlay facing both directions
          B.panel('crystalGlow', 0.28, 3.35, 2.46, px, 3.45, pz, yaw, 0, 0);
          // Projecting cornice + sentinel monolith capstone
          B.box('stoneDark', 2.95, 0.46, 2.85, px, 6.72, pz, yaw, 0, 0, 0.38, mossy, false);
          B.box('stone', 1.55, 1.55, 1.55, px, 7.68, pz, yaw, 0, 0, 0.36, mossy, false);
          B.cone('stoneDark', 1.05, 1.15, 4, px, 8.95, pz, yaw + Math.PI * 0.25, 0.42, mossy);
          // Mossy vine cushions draping the pier shoulder
          B.dome('foliage', 1.12, 1.25, 0.62, 1.15, 7, px, 6.95, pz, yaw + side, 0, 0, mossLeaf, false);
          // Glowing spotted fairy mushrooms nestled at the pier feet
          const [mx, mz] = toW(side * (halfSpan - 1.55), 1.35);
          B.cyl('stone', 0.14, 0.18, 0.58, 6, mx, 0.29, mz, 0, 0, 0, 0.4, [0.92, 0.94, 0.88]);
          B.dome('fairyCap', 0.52, 1.0, 0.65, 1.0, 8, mx, 0.58, mz, side, 0, 0, [0.76, 0.98, 1.0], false);
          if (!low) {
            const [mx2, mz2] = toW(side * (halfSpan - 1.95), -1.15);
            B.cyl('stone', 0.10, 0.13, 0.38, 6, mx2, 0.19, mz2, 0, 0, 0, 0.4, [0.92, 0.94, 0.88]);
            B.dome('fairyCap', 0.34, 1.0, 0.65, 1.0, 7, mx2, 0.38, mz2, -side, 0, 0, [0.76, 0.98, 1.0], false);
          }
          // Hanging warm amber forest lantern suspended cleanly inside the arch
          const [lx, lz] = toW(side * (halfSpan - 1.65), 0);
          B.box('iron', 1.05, 0.14, 0.16, lx + cosY * side * 0.35, 4.95, lz - sinY * side * 0.35, yaw, 0, 0, 0.5, null, false);
          B.panel('windowGlow', 0.42, 0.58, 0.42, lx, 4.52, lz, yaw, 0, 0);
          B.cone('iron', 0.40, 0.28, 4, lx, 4.92, lz, yaw + Math.PI * 0.25, 0.5);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 4.52, lz, 1.65, lanternTex, side > 0 ? 0.9 : 2.6);
          addPool(lx, lz, 6.2, WARM_AMBER);
          obs.push({ x: px, z: pz, r: 1.75 });
        });

        // Curved 7-voussoir druidic stone arch spanning cleanly overhead (y=5.8..8.3m)
        const archSteps = 7;
        for (let i = 0; i < archSteps; i++) {
          const u = (i / (archSteps - 1)) * 2 - 1; // -1..+1
          const ax = u * (halfSpan - 1.05);
          const ay = 5.95 + Math.cos(u * Math.PI * 0.5) * 2.15;
          const tilt = -Math.sin(u * Math.PI * 0.5) * 0.42;
          const [wx, wz] = toW(ax, 0);
          const isKey = i === 3;
          B.box(isKey ? 'stoneDark' : 'stone', isKey ? 1.55 : 2.15, isKey ? 1.75 : 1.25, isKey ? 2.15 : 1.78, wx, ay, wz, yaw, 0, tilt, 0.36, isKey ? mossy : warmSt, false);
          if (isKey) {
            B.panel('crystalGlow', 0.44, 0.85, 2.24, wx, ay, wz, yaw, 0, 0);
          }
          if (!low && (i === 1 || i === 3 || i === 5)) {
            B.dome('foliage', 1.05, 1.35, 0.55, 1.05, 7, wx, ay + 0.72, wz, yaw + i, 0, 0, mossLeaf, false);
          }
        }
        const hyG = wg ? wg.terrainHeight(cx, cz) : 0;
        addPool(cx, cz, 5.2, EMERALD_CYAN, 0.08, -1.2);
        fireflyZones.push([cx, hyG + 1.4, cz, 8.5]);
        fairyZones.push([cx, hyG + 0.8, cz, 5.5, [0.30, 0.98, 0.72]]);
      }

      if (lm && lm.kind === 'ww_shrine') {
        // WHISPERWOOD LANDMARK #2: Ancient Sylvan Lantern Shrine & Hollow
        const cx = rec.cx, cz = rec.cz;
        // Face back toward the road!
        const roadPt = rec.anchor;
        const faceYaw = Math.atan2(roadPt.x - cx, roadPt.z - cz);
        const cosY = Math.cos(faceYaw), sinY = Math.sin(faceYaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const mossy = [0.78, 0.94, 0.74];
        const warmSt = [0.90, 0.94, 0.86];
        const bark = [0.72, 0.62, 0.50];

        // Two-tier sunken octagonal flagstone dais (deep skirt ensures zero corner float on slight slope!)
        B.cyl('stoneDark', 6.85, 7.35, 1.05, 8, cx, -0.18, cz, faceYaw + Math.PI * 0.125, 0, 0, 0.38, mossy);
        B.cyl('stone', 5.65, 6.05, 0.42, 8, cx, 0.44, cz, faceYaw + Math.PI * 0.125, 0, 0, 0.34, warmSt, false);
        // Entrance stone steps facing the highway
        addDaisSteps(B, toW, faceYaw, 'stone', mossy, 5.22, 6.45, 0.65, 3.4);
        // Central glowing emerald forest spring basin + floating Sylvan Crystal Cluster
        B.cyl('stoneDark', 2.45, 2.75, 0.68, 10, cx, 0.72, cz, 0, 0, 0, 0.38, mossy);
        B.cyl('fairyPool', 2.02, 2.02, 0.16, 10, cx, 0.96, cz, 0, 0, 0, 0.5, [0.65, 1.0, 0.88], false);
        B.cone('crystalGlow', 0.54, 2.15, 6, cx, 2.18, cz, 0.2, 0.5, [0.72, 1.0, 0.88]);
        B.cone('crystalGlow', 0.32, 1.35, 5, cx + 0.58, 1.65, cz - 0.25, 0.9, 0.5, [0.62, 1.0, 0.94]);
        B.cone('crystalGlow', 0.28, 1.20, 5, cx - 0.52, 1.58, cz + 0.32, 2.1, 0.5, [0.62, 1.0, 0.94]);
        if (this.addFlameGlowSprite) this.addFlameGlowSprite(cx, 2.55, cz, 2.4, blueTex, 0.7);
        addPool(cx, cz, 6.6, EMERALD_CYAN, 0.12, -1.5);
        obs.push({ x: cx, z: cz, r: 2.55 });

        // 4 curved ancient sylvan stone-and-timber shrine pillars arching behind the basin + hanging amber lanterns
        const pAngs = [-0.68, -0.22, 0.22, 0.68];
        pAngs.forEach((aRel, k) => {
          const a = Math.PI + aRel * Math.PI * 0.58; // rear semicircle away from road
          const lx = Math.sin(a) * 4.85, lz = Math.cos(a) * 4.85;
          const [px, pz] = toW(lx, lz);
          const pYaw = Math.atan2(cx - px, cz - pz);
          B.cyl('stoneDark', 0.62, 0.78, 1.35, 6, px, 0.95, pz, pYaw, 0, 0, 0.40, mossy);
          B.cyl('timber', 0.36, 0.46, 3.85, 7, px, 3.25, pz, pYaw, 0.16, 0, 0.44, bark);
          // Inward-curving sylvan bough & hanging amber lantern
          const [bx, bz] = toW(lx * 0.74, lz * 0.74);
          B.box('timber', 0.32, 0.32, 2.05, bx, 4.95, bz, pYaw, 0.24, 0, 0.46, bark, false);
          const [lanX, lanZ] = toW(lx * 0.64, lz * 0.64);
          B.panel('windowGlow', 0.36, 0.50, 0.36, lanX, 4.22, lanZ, pYaw, 0, 0);
          B.cone('iron', 0.34, 0.24, 4, lanX, 4.56, lanZ, pYaw + 0.78, 0.5);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lanX, 4.22, lanZ, 1.45, lanternTex, k * 1.2 + 0.4);
          addPool(lanX, lanZ, 5.2, WARM_AMBER, 0.12);
          // Sculpted mossy stone pillar capital + delicate natural draped ivy crest (no round dome hats!)
          B.box('stoneDark', 1.12, 0.34, 1.12, px, 5.26, pz, pYaw, 0, 0, 0.40, mossy, false);
          B.cone('stone', 0.62, 0.72, 4, px, 5.78, pz, pYaw + Math.PI * 0.25, 0.40, warmSt);
          if (!low) {
            B.dome('foliage', 0.62, 1.18, 0.34, 0.92, 6, px, 5.42, pz, pYaw + k * 0.9, 0, 0, [0.38, 0.66, 0.34], false);
          }
          obs.push({ x: px, z: pz, r: 0.78 });
        });
        // Connecting curved sylvan stone-and-timber cornice arches between the 4 pillars
        for (let i = 0; i < 3; i++) {
          const a0 = Math.PI + pAngs[i] * Math.PI * 0.58;
          const a1 = Math.PI + pAngs[i + 1] * Math.PI * 0.58;
          const am = (a0 + a1) * 0.5;
          const [mx, mz] = toW(Math.sin(am) * 4.65, Math.cos(am) * 4.65);
          const mYaw = faceYaw + am + Math.PI * 0.5;
          B.box('timber', 0.36, 0.44, 3.25, mx, 5.18, mz, mYaw, 0, 0, 0.46, bark, false);
          B.box('stoneDark', 0.62, 0.38, 1.05, mx, 5.56, mz, mYaw, 0, 0, 0.40, mossy, false);
          if (i === 1) {
            B.panel('crystalGlow', 0.48, 0.72, 0.26, mx, 6.08, mz, faceYaw, 0, 0);
          }
        }
        // Glowing spotted fairy mushrooms encircling the rim
        const mCount = low ? 4 : 7;
        for (let i = 0; i < mCount; i++) {
          const a = (i / mCount) * Math.PI * 2 + 0.35;
          if (Math.cos(a) > 0.78) continue; // leave front steps open
          const [mx, mz] = toW(Math.sin(a) * 5.25, Math.cos(a) * 5.25);
          B.cyl('stone', 0.14, 0.19, 0.55, 6, mx, 0.82, mz, a, 0, 0, 0.4, [0.94, 0.96, 0.90]);
          B.dome('fairyCap', 0.56, 1.0, 0.66, 1.0, 8, mx, 1.12, mz, a, 0, 0, [0.74, 1.0, 0.96], false);
        }
        const hyS = wg ? wg.terrainHeight(cx, cz) : 0;
        fireflyZones.push([cx, hyS + 1.6, cz, 6.5]);
        fairyZones.push([cx, hyS + 1.0, cz, 4.8, [0.28, 0.98, 0.76]]);
      }

      if (lm && lm.kind === 'cat_gate') {
        // CATACOMBS LANDMARK #1: Gothic Crypt Gatehouse Arch (straddling Boss Road)
        const pt = this._sampleRoadPath(rec.path, lm.dist);
        const cx = pt.x, cz = pt.z, yaw = pt.ang;
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const crypt = [0.72, 0.76, 0.86];
        const darkSt = [0.64, 0.68, 0.78];
        const halfSpan = 6.45;

        [-1, 1].forEach((side) => {
          const [px, pz] = toW(side * halfSpan, 0);
          // Stepped fortified gothic bastion tower
          B.box('stoneDark', 3.35, 0.92, 3.35, px, 0.46, pz, yaw, 0, 0, 0.38, darkSt);
          B.box('slate', 2.48, 6.45, 2.48, px, 3.95, pz, yaw, 0, 0, 0.42, crypt);
          // Flared corner gothic buttresses
          [-1, 1].forEach((fb) => {
            const [bx, bz] = toW(side * (halfSpan + 0.55), fb * 1.42);
            B.box('stoneDark', 0.95, 4.25, 0.95, bx, 2.12, bz, yaw, fb * 0.10, -side * 0.08, 0.40, darkSt);
          });
          // Glowing spectral slit windows + steep gothic needle spire + iron cross finial
          B.panel('crystalGlow', 0.24, 2.25, 2.58, px, 4.65, pz, yaw, 0, 0);
          B.box('stoneDark', 2.86, 0.42, 2.86, px, 7.28, pz, yaw, 0, 0, 0.40, darkSt, false);
          B.cone('slate', 1.72, 3.15, 4, px, 9.05, pz, yaw + Math.PI * 0.25, 0.44, [0.60, 0.65, 0.78]);
          B.box('iron', 0.12, 0.95, 0.12, px, 10.95, pz, yaw, 0, 0, 0.5, null, false);
          B.box('iron', 0.52, 0.10, 0.10, px, 11.12, pz, yaw, 0, 0, 0.5, null, false);
          // Tattered crimson-violet gothic banner hanging down front & back
          const [banX, banZ] = toW(side * (halfSpan - 0.15), 1.42);
          B.box('iron', 1.25, 0.10, 0.10, banX, 5.95, banZ, yaw, 0, 0, 0.5, null, false);
          B.panel('canvasCrimson', 0.98, 2.85, 0.08, banX, 4.48, banZ, yaw, 0, 0);
          // Forward spectral-teal crypt brazier on pedestal
          const [fx, fz] = toW(side * (halfSpan - 1.55), 1.85);
          B.box('stoneDark', 1.02, 1.38, 1.02, fx, 0.69, fz, yaw, 0, 0, 0.42, darkSt);
          B.cyl('iron', 0.66, 0.42, 0.48, 6, fx, 1.62, fz, yaw, 0, 0, 0.5, null, false);
          B.cone('crystalGlow', 0.40, 1.15, 6, fx, 2.28, fz, yaw + side, 0.5);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(fx, 2.42, fz, 2.15, blueTex, side > 0 ? 0.8 : 2.3);
          addPool(fx, fz, 6.6, SPECTRAL_TEAL, 0.09, -1.1);
          obs.push({ x: px, z: pz, r: 1.85 });
        });

        // Pointed Gothic Arch spanning cleanly overhead (y=5.9..9.1m)
        const gSteps = 8;
        for (let i = 0; i < gSteps; i++) {
          const u = (i / (gSteps - 1)) * 2 - 1; // -1..+1
          const ax = u * (halfSpan - 1.0);
          const ay = 6.05 + (1.0 - Math.pow(Math.abs(u), 1.25)) * 2.85;
          const tilt = -Math.sign(u) * 0.46;
          const [wx, wz] = toW(ax, 0);
          B.box('slate', 1.85, 1.18, 1.72, wx, ay, wz, yaw, 0, tilt, 0.42, crypt, false);
        }
        // Central pointed gable capstone & spectral emblem
        B.cone('stoneDark', 1.28, 1.75, 4, cx, 9.75, cz, yaw + Math.PI * 0.25, 0.44, darkSt);
        B.panel('crystalGlow', 0.55, 0.95, 1.86, cx, 8.65, cz, yaw, 0, 0);
        // Suspended wrought-iron portcullis teeth safely overhead (y=5.7..6.5m)
        const teeth = low ? 5 : 9;
        for (let t = 0; t < teeth; t++) {
          const txOff = ((t / (teeth - 1)) * 2 - 1) * (halfSpan - 2.1);
          const [txW, tzW] = toW(txOff, 0);
          B.box('iron', 0.14, 1.15, 0.14, txW, 6.35, tzW, yaw, 0, 0, 0.5, null, false);
          B.cyl('iron', 0.10, 0.01, 0.46, 4, txW, 5.56, tzW, yaw + Math.PI * 0.25, 0, 0, 0.5, null, false);
        }
        B.box('iron', (halfSpan - 1.8) * 2, 0.16, 0.18, cx, 6.55, cz, yaw, 0, 0, 0.5, null, false);
        const hyC = wg ? wg.terrainHeight(cx, cz) : 0;
        fairyZones.push([cx, hyC + 0.9, cz, 6.0, [0.24, 0.94, 0.98]]);
      }

      if (lm && lm.kind === 'cat_shrine') {
        // CATACOMBS LANDMARK #2: Spectral Brazier Ossuary Shrine (dead-flat clearing!)
        const cx = rec.cx, cz = rec.cz;
        const roadPt = rec.anchor;
        const faceYaw = Math.atan2(roadPt.x - cx, roadPt.z - cz);
        const cosY = Math.cos(faceYaw), sinY = Math.sin(faceYaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const crypt = [0.72, 0.76, 0.86];
        const darkSt = [0.62, 0.66, 0.76];

        // Stepped octagonal dark-slate ossuary dais + road-facing steps
        B.cyl('stoneDark', 7.15, 7.65, 0.85, 8, cx, -0.05, cz, faceYaw + Math.PI * 0.125, 0, 0, 0.40, darkSt);
        B.cyl('slate', 5.85, 6.25, 0.36, 8, cx, 0.46, cz, faceYaw + Math.PI * 0.125, 0, 0, 0.42, crypt, false);
        addDaisSteps(B, toW, faceYaw, 'slate', crypt, 5.40, 6.72, 0.64, 3.6);

        // Central gothic reliquary altar + roaring spectral-teal soul crystal brazier
        B.box('stoneDark', 2.85, 0.52, 2.85, cx, 0.82, cz, faceYaw, 0, 0, 0.42, darkSt);
        B.box('slate', 1.95, 1.25, 1.95, cx, 1.62, cz, faceYaw, 0, 0, 0.44, crypt);
        B.cyl('iron', 0.96, 0.62, 0.58, 8, cx, 2.48, cz, faceYaw, 0, 0, 0.5, null, false);
        B.cone('crystalGlow', 0.58, 2.15, 6, cx, 3.65, cz, faceYaw + 0.3, 0.5, [0.78, 1.0, 1.0]);
        if (this.addFlameGlowSprite) this.addFlameGlowSprite(cx, 3.65, cz, 2.85, blueTex, 0.5);
        addPool(cx, cz, 7.2, SPECTRAL_TEAL, 0.12, -1.6);
        obs.push({ x: cx, z: cz, r: 1.95 });

        // 4 rear gothic crypt colonnade piers + 2 full pointed arches + 1 fractured ruin bay
        const pAngs = [-0.72, -0.24, 0.24, 0.72];
        const pPos = [];
        pAngs.forEach((aRel, k) => {
          const a = Math.PI + aRel * Math.PI * 0.60;
          const [px, pz] = toW(Math.sin(a) * 5.25, Math.cos(a) * 5.25);
          const pYaw = Math.atan2(cx - px, cz - pz);
          pPos.push([px, pz, pYaw]);
          const brokenPier = k === 3;
          const ph = brokenPier ? 3.25 : 5.45;
          B.box('stoneDark', 1.32, 0.68, 1.32, px, 0.88, pz, pYaw, 0, 0, 0.42, darkSt);
          B.box('slate', 0.94, ph, 0.94, px, 1.22 + ph * 0.5, pz, pYaw, 0, 0, 0.44, crypt);
          if (!brokenPier) {
            B.cone('slate', 0.76, 1.45, 4, px, 1.22 + ph + 0.72, pz, pYaw + Math.PI * 0.25, 0.44, darkSt);
            // Wrought-iron hanging spectral lantern facing center
            const [lx, lz] = toW(Math.sin(a) * 4.35, Math.cos(a) * 4.35);
            B.panel('crystalGlow', 0.32, 0.46, 0.32, lx, 3.85, lz, pYaw, 0, 0);
            B.cone('iron', 0.32, 0.24, 4, lx, 4.18, lz, pYaw + 0.78, 0.5);
            if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 3.85, lz, 1.45, blueTex, k * 1.4 + 0.2);
            addPool(lx, lz, 4.8, SPECTRAL_TEAL, 0.12);
          } else {
            // Tumbled fallen gothic masonry blocks beside the ruined eastern pier
            const [rx, rz] = toW(Math.sin(a) * 4.65 + 1.25, Math.cos(a) * 4.65 + 1.15);
            B.box('slate', 1.15, 0.72, 0.88, rx, 0.82, rz, pYaw + 0.6, 0.18, 0.22, 0.42, crypt);
            B.box('stoneDark', 0.86, 0.54, 0.72, rx + 0.8, 0.68, rz - 0.6, pYaw - 0.4, -0.14, 0.12, 0.42, darkSt);
          }
          obs.push({ x: px, z: pz, r: 0.88 });
        });
        // Two pointed gothic connecting arches (bays 0-1 and 1-2)
        for (let i = 0; i < 2; i++) {
          const [x0, z0] = pPos[i], [x1, z1] = pPos[i + 1];
          const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
          const bYaw = Math.atan2(x1 - x0, z1 - z0);
          const span = Math.hypot(x1 - x0, z1 - z0);
          B.box('slate', 0.78, 0.78, span * 0.56, (x0 + mx) * 0.5, 6.25, (z0 + mz) * 0.5, bYaw, -0.34, 0, 0.44, crypt, false);
          B.box('slate', 0.78, 0.78, span * 0.56, (x1 + mx) * 0.5, 6.25, (z1 + mz) * 0.5, bYaw, 0.34, 0, 0.44, crypt, false);
        }
        const hyO = wg ? wg.terrainHeight(cx, cz) : 0;
        fairyZones.push([cx, hyO + 1.1, cz, 5.5, [0.22, 0.96, 1.0]]);
      }

      if (lm && lm.kind === 'bad_aqueduct') {
        // BADLANDS LANDMARK #1: Colossal Ruined Sandstone Aqueduct Arches (straddling Boss Road)
        const pt = this._sampleRoadPath(rec.path, lm.dist);
        const cx = pt.x, cz = pt.z, yaw = pt.ang;
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const sand = [1.26, 1.00, 0.70];
        const ochre = [1.12, 0.80, 0.48];
        const darkSand = [0.94, 0.68, 0.44];
        const piersX = [-17.2, -6.65, 6.65, 17.2];

        piersX.forEach((pxLocal, idx) => {
          const [px, pz] = toW(pxLocal, 0);
          const isCollapsedEnd = idx === 3;
          const ph = isCollapsedEnd ? 4.35 : 7.45;
          // Heavy battered dressed-sandstone pier + terracotta band courses
          B.box('stone', 3.45, 0.95, 3.25, px, 0.48, pz, yaw, 0, 0, 0.38, darkSand);
          B.box('stone', 2.55, ph, 2.45, px, 0.95 + ph * 0.5, pz, yaw, 0, 0, 0.34, sand);
          B.box('stone', 2.82, 0.36, 2.72, px, 3.85, pz, yaw, 0, 0, 0.38, ochre, false);
          if (!isCollapsedEnd) {
            B.box('stone', 2.95, 0.46, 2.85, px, 8.42, pz, yaw, 0, 0, 0.38, ochre, false);
          } else {
            // Ruined jagged broken top + fallen desert sandstone rubble blocks safely off right shoulder
            B.box('stone', 1.45, 0.85, 1.35, px - cosY * 0.45, 5.55, pz + sinY * 0.45, yaw, 0, 0.16, 0.36, ochre, false);
            const [rx1, rz1] = toW(14.0, 2.35);
            const [rx2, rz2] = toW(12.2, -1.95);
            B.box('stone', 2.15, 1.12, 1.45, rx1, 0.56, rz1, yaw + 0.45, 0.14, 0.12, 0.38, sand);
            B.box('stone', 1.55, 0.88, 1.25, rx2, 0.44, rz2, yaw - 0.52, -0.10, 0.18, 0.38, ochre);
          }
          // Twin central road piers get crimson desert war-banners + blazing sandstone war-braziers!
          if (idx === 1 || idx === 2) {
            const side = idx === 1 ? -1 : 1;
            const [banX, banZ] = toW(pxLocal, 1.38);
            B.box('gold', 1.45, 0.12, 0.12, banX, 6.85, banZ, yaw, 0, 0, 0.5, null, false);
            B.panel('canvasCrimson', 1.18, 3.45, 0.08, banX, 5.05, banZ, yaw, 0, 0);
            const [fx, fz] = toW(pxLocal - side * 1.45, 1.95);
            B.box('stone', 1.05, 1.45, 1.05, fx, 0.72, fz, yaw, 0, 0, 0.38, ochre);
            B.cyl('iron', 0.68, 0.44, 0.46, 6, fx, 1.66, fz, yaw, 0, 0, 0.5, null, false);
            B.dome('emberGlow', 0.52, 1.0, 0.82, 1.0, 7, fx, 1.95, fz, idx, 0, 0, null, false);
            if (this.addFlameGlowSprite) this.addFlameGlowSprite(fx, 2.25, fz, 2.25, glowTex, idx * 1.3 + 0.6);
            addPool(fx, fz, 6.8, SOLAR_FIRE, 0.09, -1.2);
          }
          obs.push({ x: px, z: pz, r: 1.82 });
        });

        // Helper for curved sandstone aqueduct arch bay between xA and xB
        const buildSandArch = (xA, xB, brokenRight) => {
          const mid = (xA + xB) * 0.5;
          const half = (xB - xA) * 0.5 - 1.1;
          const steps = brokenRight ? 4 : 7;
          for (let i = 0; i < steps; i++) {
            const u = (i / 6) * 2 - 1;
            const ax = mid + u * half;
            const ay = 6.15 + Math.cos(u * Math.PI * 0.5) * 2.15;
            const tilt = -Math.sin(u * Math.PI * 0.5) * 0.44;
            const [wx, wz] = toW(ax, 0);
            B.box('stone', 2.05, 1.18, 1.92, wx, ay, wz, yaw, 0, tilt, 0.36, sand, false);
          }
          // Upper aqueduct water-channel deck + side parapet walls
          const deckLen = brokenRight ? (xB - xA) * 0.45 : (xB - xA);
          const deckCenter = brokenRight ? (xA + deckLen * 0.5) : mid;
          const [dx, dz] = toW(deckCenter, 0);
          B.box('stone', deckLen + 0.4, 0.72, 2.35, dx, 8.78, dz, yaw, 0, 0, 0.36, ochre, false);
          [-1, 1].forEach((fb) => {
            const [px, pz] = toW(deckCenter, fb * 0.96);
            B.box('stone', deckLen + 0.2, 0.85, 0.38, px, 9.52, pz, yaw, 0, 0, 0.36, sand, false);
          });
        };
        buildSandArch(piersX[0], piersX[1], false); // Full left desert arch
        buildSandArch(piersX[1], piersX[2], false); // Full central highway arch (13m span!)
        buildSandArch(piersX[2], piersX[3], true);  // Dramatic half-collapsed eastern ruin arch
      }

      if (lm && lm.kind === 'bad_obelisk') {
        // BADLANDS LANDMARK #2: Sun-Bleached Desert Waystation & Carved Solar Obelisk
        const cx = rec.cx, cz = rec.cz;
        const roadPt = rec.anchor;
        const faceYaw = Math.atan2(roadPt.x - cx, roadPt.z - cz);
        const cosY = Math.cos(faceYaw), sinY = Math.sin(faceYaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const sand = [1.26, 1.00, 0.70];
        const ochre = [1.12, 0.80, 0.48];
        const darkSand = [0.94, 0.68, 0.44];

        // Stepped carved-sandstone caravan terrace (deep base skirt prevents corner floating on dune slope)
        B.cyl('stone', 7.35, 7.95, 1.25, 8, cx, -0.22, cz, faceYaw + Math.PI * 0.125, 0, 0, 0.38, darkSand);
        B.cyl('stone', 6.15, 6.55, 0.38, 8, cx, 0.48, cz, faceYaw + Math.PI * 0.125, 0, 0, 0.34, sand, false);
        addDaisSteps(B, toW, faceYaw, 'stone', ochre, 5.68, 6.96, 0.67, 3.8);

        // Towering Carved Solar Obelisk (h = 10.8m) at rear-left focal point — visible far down highway!
        const [ox, oz] = toW(-2.35, -2.55);
        B.box('stone', 2.85, 0.72, 2.85, ox, 0.92, oz, faceYaw, 0, 0, 0.38, darkSand);
        B.box('stone', 2.15, 0.58, 2.15, ox, 1.54, oz, faceYaw, 0, 0, 0.36, ochre);
        B.cyl('stone', 0.62, 1.18, 7.65, 4, ox, 5.62, oz, faceYaw + Math.PI * 0.25, 0, 0, 0.34, sand);
        // Three inlaid burnished-gold band collars + golden pyramidion + glowing solar crystal apex
        [3.2, 5.4, 7.6].forEach((gy, k) => {
          const gr = 1.06 - k * 0.16;
          B.cyl('gold', gr, gr + 0.04, 0.22, 4, ox, gy, oz, faceYaw + Math.PI * 0.25, 0, 0, 0.5, null, false);
        });
        B.cone('gold', 0.64, 1.18, 4, ox, 10.02, oz, faceYaw + Math.PI * 0.25, 0.5);
        B.cone('emberGlow', 0.38, 0.95, 6, ox, 10.95, oz, faceYaw, 0.5);
        if (this.addFlameGlowSprite) this.addFlameGlowSprite(ox, 11.05, oz, 2.8, glowTex, 0.9);
        addPool(ox, oz, 6.4, SOLAR_FIRE, 0.14, -1.3);
        obs.push({ x: ox, z: oz, r: 1.65 });

        // Shaded Desert Caravan Awning + Ruined Sandstone Wall Arch on rear-right side
        const [ax, az] = toW(2.45, -1.75);
        const [wbX, wbZ] = toW(2.45, -3.15);
        // Back weathered sandstone wall + arch ribs
        B.box('stone', 4.2, 3.25, 0.68, wbX, 2.22, wbZ, faceYaw, 0, 0, 0.36, sand);
        B.box('stone', 4.45, 0.36, 0.88, wbX, 3.92, wbZ, faceYaw, 0, 0, 0.38, ochre, false);
        // 4 cedar shade poles + sloped crimson desert canopy
        [[-1.85, -1.25, 3.85], [1.85, -1.25, 3.85], [-1.85, 1.45, 3.05], [1.85, 1.45, 3.05]].forEach(([pxL, pzL, ph]) => {
          const [pxW, pzW] = toW(2.45 + pxL, -1.75 + pzL);
          B.cyl('timber', 0.11, 0.13, ph, 5, pxW, 0.65 + ph * 0.5, pzW, faceYaw, 0, 0, 0.46, [0.86, 0.68, 0.48]);
        });
        B.box('canvasCrimson', 4.25, 0.10, 3.35, ax, 4.10, az, faceYaw, 0.28, 0, 0.45, [1.08, 0.84, 0.68], false);
        // Caravan supply crates & timber barrels under shade
        const [crX, crZ] = toW(3.35, -2.05);
        const [brX, brZ] = toW(2.15, -2.00);
        B.box('timber', 1.05, 0.92, 0.95, crX, 1.10, crZ, faceYaw + 0.25, 0, 0, 0.45, [0.92, 0.76, 0.54]);
        B.cyl('timber', 0.38, 0.42, 0.88, 7, brX, 1.08, brZ, 0, 0, 0, 0.45, [0.85, 0.68, 0.48]);
        obs.push({ x: ax, z: az, r: 1.85 });

        // Crackling desert caravan campfire + timber benches seated cleanly ON TOP of the 0.67m sandstone terrace
        const [cfX, cfZ] = toW(-1.55, 2.25);
        addCampfireAndBenches(B, this, obs, cfX, cfZ, glowTex, 1.1, {
          baseY: 0.67, benchRad: 2.05,
          stoneMat: 'stone', stoneTint: ochre, benchMat: 'timber', benchTint: [0.92, 0.76, 0.55]
        });
        addPool(cfX, cfZ, 6.2, SOLAR_FIRE, 0.74);
        const hyD = wg ? wg.terrainHeight(cx, cz) : 0;
        fairyZones.push([cx, hyD + 1.0, cz, 5.8, [1.0, 0.64, 0.24]]);
      }

      // ---- Wave 2 Phase 2: Zones 4–7 Endgame Handcrafted Landmarks ----
      if (lm && lm.kind === 'fp_bridge') {
        // FROSTPEAK LANDMARK #1: Frozen Runic Ice-Bridge Arch (straddling Boss Road)
        const pt = this._sampleRoadPath(rec.path, lm.dist);
        const cx = pt.x, cz = pt.z, yaw = pt.ang;
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const frostSt = [0.86, 0.94, 1.08];
        const darkIce = [0.70, 0.80, 0.96];
        const halfSpan = 6.45;

        [-1, 1].forEach((side) => {
          const [px, pz] = toW(side * halfSpan, 0);
          B.box('stone', 3.45, 0.92, 3.35, px, 0.46, pz, yaw, 0, 0, 0.38, darkIce);
          B.box('stone', 2.48, 6.15, 2.42, px, 3.85, pz, yaw, 0, 0, 0.34, frostSt);
          // Thick snow-draped ledges + jutting glacial ice spires framing the towers
          B.box('snow', 2.95, 0.46, 2.85, px, 7.05, pz, yaw, 0, 0, 0.44, null, false);
          B.cone('crystalGlow', 1.12, 3.25, 6, px, 8.85, pz, yaw + side * 0.4, 0.5, [0.84, 0.98, 1.0]);
          const [spX, spZ] = toW(side * (halfSpan + 1.65), 0.75);
          B.cone('crystalGlow', 0.68, 3.65, 5, spX, 1.75, spZ, yaw + side * 0.6, 0.5, [0.76, 0.96, 1.0]);
          // Vertical glowing frost-rune inlay
          B.panel('crystalGlow', 0.28, 3.45, 2.52, px, 3.75, pz, yaw, 0, 0);
          // Forward frost-flame pedestal braziers lighting the snowy road passage
          const [fx, fz] = toW(side * (halfSpan - 1.55), 1.85);
          B.box('stone', 1.05, 1.38, 1.05, fx, 0.69, fz, yaw, 0, 0, 0.38, frostSt);
          B.box('snow', 1.14, 0.18, 1.14, fx, 1.44, fz, yaw, 0, 0, 0.45, null, false);
          B.cone('crystalGlow', 0.44, 1.25, 6, fx, 2.15, fz, yaw + side, 0.5);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(fx, 2.35, fz, 2.25, blueTex, side > 0 ? 0.6 : 2.2);
          addPool(fx, fz, 6.6, FROST_CYAN, 0.09, -1.2);
          obs.push({ x: px, z: pz, r: 1.85 });
        });

        // Curved translucent glacial ice & snow-capped bridge span overhead
        const bSteps = 7;
        for (let i = 0; i < bSteps; i++) {
          const u = (i / (bSteps - 1)) * 2 - 1;
          const ax = u * (halfSpan - 1.0);
          const ay = 6.05 + Math.cos(u * Math.PI * 0.5) * 2.25;
          const tilt = -Math.sin(u * Math.PI * 0.5) * 0.42;
          const [wx, wz] = toW(ax, 0);
          B.box(i % 2 === 1 ? 'crystalGlow' : 'stone', 2.08, 1.15, 2.10, wx, ay, wz, yaw, 0, tilt, 0.38, i % 2 === 1 ? [0.80, 0.98, 1.0] : frostSt, false);
          B.box('snow', 2.14, 0.34, 2.24, wx, ay + 0.68, wz, yaw, 0, tilt, 0.45, null, false);
          if (!low || i % 2 === 0) {
            // Hanging crystalline icicle teeth pointing downward cleanly overhead (y=5.4..7.2m)
            B.cyl('crystalGlow', 0.24, 0.02, 1.15 + (i === 3 ? 0.35 : 0), 5, wx, ay - 0.98, wz, yaw + i, 0, 0, 0.5, [0.85, 0.98, 1.0], false);
          }
        }
        const hyF = wg ? wg.terrainHeight(cx, cz) : 0;
        fairyZones.push([cx, hyF + 1.2, cz, 6.5, [0.68, 0.96, 1.0]]);
      }

      if (lm && lm.kind === 'fp_cairn') {
        // FROSTPEAK LANDMARK #2: Frostbound Runic Cairn & Glacial Sanctuary
        const cx = rec.cx, cz = rec.cz;
        const roadPt = rec.anchor;
        const faceYaw = Math.atan2(roadPt.x - cx, roadPt.z - cz);
        const cosY = Math.cos(faceYaw), sinY = Math.sin(faceYaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const frostSt = [0.86, 0.94, 1.08];
        const darkIce = [0.70, 0.80, 0.96];

        // Octagonal snow-trimmed granite dais + road-facing steps
        B.cyl('stone', 6.85, 7.35, 0.85, 8, cx, -0.05, cz, faceYaw + Math.PI * 0.125, 0, 0, 0.38, darkIce);
        B.cyl('snow', 5.85, 6.15, 0.28, 8, cx, 0.44, cz, faceYaw + Math.PI * 0.125, 0, 0, 0.44, null, false);
        addDaisSteps(B, toW, faceYaw, 'stone', frostSt, 5.40, 6.48, 0.58, 3.4);

        // Centerpiece Towering Runic Glacial Cairn (h = 8.4m) pierced by glowing ice crystal blades
        B.cyl('stone', 2.25, 2.65, 1.15, 7, cx, 1.02, cz, faceYaw, 0, 0, 0.38, darkIce);
        B.cyl('stone', 1.45, 2.05, 2.15, 7, cx, 2.62, cz, faceYaw + 0.4, 0, 0, 0.36, frostSt);
        B.box('snow', 2.20, 0.32, 2.20, cx, 3.72, cz, faceYaw, 0, 0, 0.45, null, false);
        B.cyl('stone', 0.88, 1.38, 2.25, 6, cx, 4.92, cz, faceYaw + 0.8, 0, 0, 0.36, frostSt);
        B.cone('crystalGlow', 0.86, 3.15, 6, cx, 7.35, cz, faceYaw + 0.3, 0.5, [0.84, 0.98, 1.0]);
        // Three angled glacial crystal blades bursting outward around the cairn core
        for (let i = 0; i < 3; i++) {
          const a = faceYaw + i * (Math.PI * 2 / 3) + 0.4;
          const [kx, kz] = toW(Math.sin(a) * 1.45, Math.cos(a) * 1.45);
          B.cone('crystalGlow', 0.48, 2.85, 5, kx, 2.65, kz, a, 0.5, [0.74, 0.96, 1.0]);
        }
        if (this.addFlameGlowSprite) this.addFlameGlowSprite(cx, 7.55, cz, 2.95, blueTex, 0.8);
        addPool(cx, cz, 7.4, FROST_CYAN, 0.12, -1.5);
        obs.push({ x: cx, z: cz, r: 2.35 });

        // 4 snow-capped glacial rune monolith pillars ringing the rear semicircle
        [-0.72, -0.24, 0.24, 0.72].forEach((aRel, k) => {
          const a = Math.PI + aRel * Math.PI * 0.58;
          const [px, pz] = toW(Math.sin(a) * 5.05, Math.cos(a) * 5.05);
          const pYaw = Math.atan2(cx - px, cz - pz);
          B.box('stone', 1.24, 3.85, 1.08, px, 2.32, pz, pYaw, 0, 0, 0.36, frostSt);
          B.box('snow', 1.38, 0.30, 1.22, px, 4.35, pz, pYaw, 0, 0, 0.45, null, false);
          B.panel('crystalGlow', 0.24, 2.25, 1.18, px, 2.35, pz, pYaw, 0, 0);
          B.cone('crystalGlow', 0.42, 1.35, 5, px, 5.15, pz, pYaw, 0.5);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(px, 5.15, pz, 1.55, blueTex, k * 1.3 + 0.3);
          addPool(px, pz, 4.8, FROST_CYAN, 0.12);
          obs.push({ x: px, z: pz, r: 0.82 });
        });
        const hyC2 = wg ? wg.terrainHeight(cx, cz) : 0;
        fairyZones.push([cx, hyC2 + 1.2, cz, 5.6, [0.68, 0.96, 1.0]]);
      }

      if (lm && lm.kind === 'br_gate') {
        // ASTRAL BREACH LANDMARK #1: Suspended Rift Conduit Gate (straddling Boss Road)
        const pt = this._sampleRoadPath(rec.path, lm.dist);
        const cx = pt.x, cz = pt.z, yaw = pt.ang;
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const hull = [0.62, 0.70, 0.88];
        const halfSpan = 6.55;

        [-1, 1].forEach((side) => {
          const [px, pz] = toW(side * halfSpan, 0);
          // Stepped metallic foundation + sleek canted astral conduit pylon (h = 9.4m)
          B.box('iron', 3.45, 0.88, 3.25, px, 0.44, pz, yaw, 0, 0, 0.48);
          B.box('slate', 2.25, 7.65, 2.15, px, 4.45, pz, yaw, 0, -side * 0.08, 0.42, hull);
          // Burnished gold energy coupling collars + vertical glowing cyan plasma strip
          [2.2, 5.0, 7.6].forEach((gy) => {
            const [gx, gz] = toW(side * (halfSpan - (gy - 4.45) * 0.08), 0);
            B.box('gold', 2.48, 0.24, 2.38, gx, gy, gz, yaw, 0, -side * 0.08, 0.5, null, false);
          });
          B.panel('crystalGlow', 0.36, 6.25, 2.28, px, 4.55, pz, yaw, 0, -side * 0.08);
          // Hovering upper split-arch wing cantilevering cleanly over the highway
          const [wx, wz] = toW(side * (halfSpan - 2.35), 0);
          B.box('slate', 4.15, 0.82, 1.55, wx, 8.65, wz, yaw, 0, side * 0.22, 0.44, hull, false);
          B.panel('crystalGlow', 3.85, 0.22, 1.66, wx, 8.32, wz, yaw, 0, side * 0.22);
          // Glowing astral beacon node at base
          const [nx, nz] = toW(side * (halfSpan - 1.55), 1.65);
          B.cyl('iron', 0.56, 0.72, 1.25, 6, nx, 0.62, nz, yaw, 0, 0, 0.48);
          B.cone('crystalGlow', 0.38, 1.25, 6, nx, 1.85, nz, yaw, 0.5);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(nx, 2.05, nz, 2.05, blueTex, side > 0 ? 0.5 : 2.1);
          addPool(nx, nz, 6.6, SPECTRAL_TEAL, 0.09, -1.3);
          obs.push({ x: px, z: pz, r: 1.85 });
        });

        // Levitating rotating Astral Core Diamond + Containment Ring suspended dead-center overhead (y=8.8m)
        const hyB = wg ? wg.terrainHeight(cx, cz) : 0;
        const coreMat = new T.MeshStandardMaterial({ color: 0x62fff2, emissive: 0x20d8d8, emissiveIntensity: 1.55, roughness: 0.2, metalness: 0.2 });
        coreMat.userData.noTerrain = true;
        const coreMesh = new T.Mesh(new T.OctahedronGeometry(1.18, 0), coreMat);
        coreMesh.position.set(cx - rec.cx, hyB + 8.95, cz - rec.cz);
        coreMesh.frustumCulled = false;
        extraMeshes.push(coreMesh);
        this._chronoGears = this._chronoGears || [];
        this._chronoGears.push({ obj: coreMesh, speed: 0.85, axis: 'y' });

        const ringMat = new T.MeshStandardMaterial({ color: 0xe6be5a, emissive: 0x5c4212, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.7 });
        ringMat.userData.noTerrain = true;
        const ringMesh = new T.Mesh(new T.TorusGeometry(2.05, 0.14, 8, low ? 18 : 28), ringMat);
        ringMesh.position.set(cx - rec.cx, hyB + 8.95, cz - rec.cz);
        ringMesh.rotation.y = yaw;
        ringMesh.frustumCulled = false;
        extraMeshes.push(ringMesh);
        this._chronoGears.push({ obj: ringMesh, speed: -0.55, axis: 'z' });

        if (this.addFlameGlowSprite) this.addFlameGlowSprite(cx, 8.95, cz, 3.6, blueTex, 1.1);
        addPool(cx, cz, 7.2, SPECTRAL_TEAL, 0.09, -1.5);
        fairyZones.push([cx, hyB + 1.4, cz, 6.2, [0.32, 0.94, 1.0]]);
      }

      if (lm && lm.kind === 'br_relay') {
        // ASTRAL BREACH LANDMARK #2: Floating Astral Crystal Relay & Monolith Ring
        const cx = rec.cx, cz = rec.cz;
        const roadPt = rec.anchor;
        const faceYaw = Math.atan2(roadPt.x - cx, roadPt.z - cz);
        const cosY = Math.cos(faceYaw), sinY = Math.sin(faceYaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const hull = [0.62, 0.70, 0.88];

        // Stepped octagonal obsidian-iron relay pad + glowing cyan conduit cross + front steps
        B.cyl('iron', 6.85, 7.45, 0.95, 8, cx, -0.08, cz, faceYaw + Math.PI * 0.125, 0, 0, 0.48);
        B.cyl('slate', 5.75, 6.05, 0.34, 8, cx, 0.48, cz, faceYaw + Math.PI * 0.125, 0, 0, 0.42, hull, false);
        addDaisSteps(B, toW, faceYaw, 'iron', null, 5.31, 6.52, 0.65, 3.4);
        B.box('crystalGlow', 10.6, 0.08, 0.34, cx, 0.67, cz, faceYaw, 0, 0, 0.5, null, false);
        B.box('crystalGlow', 0.34, 0.08, 10.6, cx, 0.674, cz, faceYaw, 0, 0, 0.5, null, false);
        // Central metallic emitter pedestal
        B.cyl('iron', 1.45, 1.95, 1.25, 8, cx, 1.18, cz, faceYaw, 0, 0, 0.48);
        B.cyl('gold', 1.56, 1.56, 0.16, 8, cx, 1.84, cz, faceYaw, 0, 0, 0.5, null, false);

        // Levitating Double-Pyramid Astral Relay Prism + Rotating Golden Containment Gyro!
        const hyR = wg ? wg.terrainHeight(cx, cz) : 0;
        const prismMat = new T.MeshStandardMaterial({ color: 0x5af8ff, emissive: 0x24d2ee, emissiveIntensity: 1.45, roughness: 0.18, metalness: 0.25 });
        prismMat.userData.noTerrain = true;
        const prism = new T.Mesh(new T.OctahedronGeometry(1.45, 0), prismMat);
        prism.scale.set(0.85, 1.85, 0.85);
        prism.position.set(cx - rec.cx, hyR + 5.15, cz - rec.cz);
        prism.frustumCulled = false;
        extraMeshes.push(prism);
        this._chronoGears = this._chronoGears || [];
        this._chronoGears.push({ obj: prism, speed: 0.72, axis: 'y' });

        const gyroMat = new T.MeshStandardMaterial({ color: 0xebc258, emissive: 0x624610, emissiveIntensity: 0.42, roughness: 0.3, metalness: 0.72 });
        gyroMat.userData.noTerrain = true;
        const gyro = new T.Mesh(new T.TorusGeometry(2.65, 0.16, 8, low ? 18 : 28), gyroMat);
        gyro.position.set(cx - rec.cx, hyR + 5.15, cz - rec.cz);
        gyro.rotation.x = 0.52;
        gyro.frustumCulled = false;
        extraMeshes.push(gyro);
        this._chronoGears.push({ obj: gyro, speed: -0.48, axis: 'y' });

        if (this.addFlameGlowSprite) this.addFlameGlowSprite(cx, 5.15, cz, 3.4, blueTex, 0.6);
        addPool(cx, cz, 7.6, SPECTRAL_TEAL, 0.12, -1.6);
        obs.push({ x: cx, z: cz, r: 2.05 });

        // 4 canted floating obsidian-iron monolith slabs hovering cleanly around the relay pad
        for (let i = 0; i < 4; i++) {
          const a = i * (Math.PI * 0.5) + Math.PI * 0.25;
          const [mx, mz] = toW(Math.sin(a) * 5.15, Math.cos(a) * 5.15);
          const mYaw = Math.atan2(cx - mx, cz - mz);
          B.box('iron', 1.35, 0.45, 1.35, mx, 0.78, mz, mYaw, 0, 0, 0.48);
          // Hovering monolith crystal-veined slab starting cleanly at y = 2.05m
          B.box('slate', 1.12, 4.25, 0.62, mx, 4.25, mz, mYaw, -0.14, 0, 0.42, hull, false);
          B.panel('crystalGlow', 0.24, 3.25, 0.72, mx, 4.25, mz, mYaw, -0.14, 0);
          B.cone('gold', 0.56, 0.85, 4, mx, 6.65, mz, mYaw + Math.PI * 0.25, 0.5);
          addPool(mx, mz, 4.2, SPECTRAL_TEAL, 0.12);
          obs.push({ x: mx, z: mz, r: 0.92 });
        }
        fairyZones.push([cx, hyR + 1.4, cz, 5.8, [0.45, 0.78, 1.0]]);
      }

      if (lm && lm.kind === 'inf_gate') {
        // INFERNAL RIFT LANDMARK #1: Obsidian Molten Horn-Gate (straddling Boss Road)
        const pt = this._sampleRoadPath(rec.path, lm.dist);
        const cx = pt.x, cz = pt.z, yaw = pt.ang;
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const obsT = [0.44, 0.38, 0.40];
        const charT = [0.34, 0.30, 0.34];
        const halfSpan = 6.55;

        [-1, 1].forEach((side) => {
          const [px, pz] = toW(side * halfSpan, 0);
          // Massive jagged charcoal-obsidian bastion pier + blazing vertical magma fissure veins
          B.box('stoneDark', 3.65, 1.05, 3.45, px, 0.52, pz, yaw, 0, 0, 0.44, charT);
          B.box('stoneDark', 2.65, 6.45, 2.55, px, 4.05, pz, yaw, 0, side * 0.06, 0.42, obsT);
          B.panel('emberGlow', 0.38, 5.15, 2.66, px, 3.95, pz, yaw, 0, side * 0.06);
          // Colossal inward-curving jagged basalt horns crowning each pier (h = 7.2..11.2m)
          const [h1x, h1z] = toW(side * (halfSpan - 0.55), 0);
          const [h2x, h2z] = toW(side * (halfSpan - 2.25), 0);
          B.cyl('stoneDark', 0.85, 1.35, 3.15, 5, h1x, 8.15, h1z, yaw, 0, side * 0.42, 0.44, charT, false);
          B.cone('stoneDark', 0.86, 3.45, 5, h2x, 10.35, h2z, yaw + side * 0.3, 0.44, obsT);
          // Scorching crimson war-banner hanging down the front pier face
          const [banX, banZ] = toW(side * halfSpan, 1.48);
          B.box('iron', 1.45, 0.14, 0.14, banX, 6.25, banZ, yaw, 0, 0, 0.5, null, false);
          B.panel('canvasCrimson', 1.16, 3.35, 0.08, banX, 4.52, banZ, yaw, 0, 0);
          // Twin roaring molten cauldron war-braziers lighting the road passage
          const [fx, fz] = toW(side * (halfSpan - 1.65), 1.95);
          B.box('stoneDark', 1.15, 1.42, 1.15, fx, 0.71, fz, yaw, 0, 0, 0.44, charT);
          B.cyl('iron', 0.78, 0.50, 0.52, 6, fx, 1.68, fz, yaw, 0, 0, 0.5, null, false);
          B.dome('emberGlow', 0.62, 1.0, 0.88, 1.0, 7, fx, 2.02, fz, side, 0, 0, null, false);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(fx, 2.38, fz, 2.55, glowTex, side > 0 ? 0.7 : 2.5);
          addPool(fx, fz, 7.2, INFERNAL_MAGMA, 0.09, -1.4);
          obs.push({ x: px, z: pz, r: 1.95 });
        });

        // Jagged obsidian volcanic cross-arch spanning cleanly overhead + fiery magma keystone core
        const iSteps = 7;
        for (let i = 0; i < iSteps; i++) {
          const u = (i / (iSteps - 1)) * 2 - 1;
          const ax = u * (halfSpan - 1.05);
          const ay = 6.15 + (1.0 - Math.pow(Math.abs(u), 1.35)) * 2.55;
          const tilt = -Math.sign(u) * 0.36;
          const [wx, wz] = toW(ax, 0);
          B.box('stoneDark', 2.15, i === 3 ? 1.85 : 1.25, 1.95, wx, ay, wz, yaw, 0, tilt, 0.44, obsT, false);
        }
        B.panel('emberGlow', 0.95, 1.25, 2.08, cx, 8.65, cz, yaw, 0, 0);
        if (this.addFlameGlowSprite) this.addFlameGlowSprite(cx, 8.75, cz, 2.8, glowTex, 1.4);
        const hyI = wg ? wg.terrainHeight(cx, cz) : 0;
        fairyZones.push([cx, hyI + 1.1, cz, 6.8, [1.0, 0.42, 0.10]]);
      }

      if (lm && lm.kind === 'inf_blade') {
        // INFERNAL RIFT LANDMARK #2: Colossal Half-Buried Obsidian Titan Blade (h = 14.5m!)
        const cx = rec.cx, cz = rec.cz;
        const roadPt = rec.anchor;
        const faceYaw = Math.atan2(roadPt.x - cx, roadPt.z - cz);
        const cosY = Math.cos(faceYaw), sinY = Math.sin(faceYaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const obsT = [0.42, 0.36, 0.38];
        const charT = [0.32, 0.28, 0.32];

        // Shattered volcanic impact crater + glowing molten fissure core
        B.cyl('stoneDark', 6.85, 7.65, 0.95, 9, cx, -0.08, cz, faceYaw, 0, 0, 0.44, charT);
        B.cyl('emberGlow', 3.45, 3.85, 0.24, 9, cx, 0.42, cz, faceYaw, 0, 0, 0.5, null, false);
        // Radiating cracked magma fissure ribs + upturned basalt crater crags around the rim (leaving front approach open!)
        const cragCount = low ? 5 : 8;
        for (let i = 0; i < cragCount; i++) {
          const a = (i / cragCount) * Math.PI * 2 + 0.25;
          if (Math.cos(a) > 0.72) continue;
          const [rx, rz] = toW(Math.sin(a) * 5.65, Math.cos(a) * 5.65);
          const rYaw = Math.atan2(cx - rx, cz - rz);
          const ch = 1.65 + (i % 3) * 0.65;
          B.cyl('stoneDark', 0.42, 1.38, ch, 5, rx, ch * 0.48, rz, rYaw, -0.32, 0, 0.44, obsT);
          if (i % 2 === 0) {
            const [fx, fz] = toW(Math.sin(a) * 3.85, Math.cos(a) * 3.85);
            B.box('emberGlow', 0.34, 0.14, 3.15, fx, 0.46, fz, rYaw, 0, 0, 0.5, null, false);
          }
        }

        // THE COLOSSAL TITAN GREATSWORD (tilted 18° dramatically in local Z/X — built cleanly as a single rotated Group!)
        const hyT = wg ? wg.terrainHeight(cx, cz) : 0;
        const swordGrp = new T.Group();
        swordGrp.position.set(cx - rec.cx, hyT + 0.35, cz - rec.cz);
        swordGrp.rotation.set(0.22, faceYaw + 0.35, 0.24);
        const mkSwordMat = (hex, emHex, emInt, rough, met) => {
          const m = new T.MeshStandardMaterial({ color: hex, emissive: emHex || 0x000000, emissiveIntensity: emInt || 0, roughness: rough, metalness: met });
          m.userData.noTerrain = true;
          return m;
        };
        const bladeMat = mkSwordMat(0x282630, 0x180909, 0.25, 0.38, 0.72);
        const edgeMat = mkSwordMat(0x464454, 0x221010, 0.2, 0.30, 0.80);
        const runeMat = mkSwordMat(0xff6b1a, 0xff4808, 1.65, 0.25, 0.2);
        const guardMat = mkSwordMat(0xd4a242, 0x4a2a08, 0.35, 0.34, 0.75);
        const gripMat = mkSwordMat(0x4a1d1d, 0x000000, 0, 0.85, 0.1);
        const addPart = (geo, mat, x, y, z, rx, ry, rz) => {
          const m = new T.Mesh(geo, mat);
          m.position.set(x, y, z);
          if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
          m.frustumCulled = false;
          swordGrp.add(m);
        };
        // Wide beveled obsidian greatsword blade plunging deep into crater (y = -1.5..8.8m)
        addPart(new T.BoxGeometry(1.95, 10.2, 0.46), bladeMat, 0, 3.65, 0);
        addPart(new T.BoxGeometry(2.35, 9.8, 0.20), edgeMat, 0, 3.65, 0);
        // Blazing molten fuller rune channel running straight up the center of the blade
        addPart(new T.BoxGeometry(0.42, 8.6, 0.54), runeMat, 0, 3.85, 0);
        // Colossal gilded horned crossguard (5.2m wide at y = 8.95m!)
        addPart(new T.BoxGeometry(5.15, 0.92, 1.05), guardMat, 0, 8.95, 0);
        addPart(new T.ConeGeometry(0.55, 1.65, 4), guardMat, -2.75, 9.55, 0, 0, 0, 0.55);
        addPart(new T.ConeGeometry(0.55, 1.65, 4), guardMat, 2.75, 9.55, 0, 0, 0, -0.55);
        addPart(new T.OctahedronGeometry(0.68, 0), runeMat, 0, 8.95, 0.25);
        // Leather-wrapped giant hilt + spiked golden pommel (y = 9.4..13.8m!)
        addPart(new T.CylinderGeometry(0.36, 0.44, 3.45, 8), gripMat, 0, 11.05, 0);
        addPart(new T.OctahedronGeometry(0.82, 0), guardMat, 0, 13.15, 0);
        extraMeshes.push(swordGrp);

        // Twin flanking molten war-braziers near road steps
        [-1, 1].forEach((side) => {
          const [bx, bz] = toW(side * 4.45, 4.65);
          B.box('stoneDark', 1.15, 1.45, 1.15, bx, 0.72, bz, faceYaw, 0, 0, 0.44, charT);
          B.cyl('iron', 0.76, 0.48, 0.52, 6, bx, 1.68, bz, faceYaw, 0, 0, 0.5, null, false);
          B.dome('emberGlow', 0.58, 1.0, 0.85, 1.0, 6, bx, 2.02, bz, side, 0, 0, null, false);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(bx, 2.35, bz, 2.35, glowTex, side > 0 ? 0.5 : 2.1);
          addPool(bx, bz, 6.2, INFERNAL_MAGMA, 0.12);
          obs.push({ x: bx, z: bz, r: 0.95 });
        });
        if (this.addFlameGlowSprite) this.addFlameGlowSprite(cx, 2.15, cz, 3.6, glowTex, 1.2);
        addPool(cx, cz, 8.2, INFERNAL_MAGMA, 0.14, -1.6);
        obs.push({ x: cx, z: cz, r: 2.35 });
        fairyZones.push([cx, hyT + 1.4, cz, 6.8, [1.0, 0.46, 0.12]]);
      }

      if (lm && lm.kind === 'cit_arch') {
        // CHRONO CITADEL LANDMARK #1: Shattered Golden Clock-Arch (straddling Boss Road)
        const pt = this._sampleRoadPath(rec.path, lm.dist);
        const cx = pt.x, cz = pt.z, yaw = pt.ang;
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const ivory = [1.08, 1.04, 0.94];
        const marbleTrim = [0.96, 0.92, 0.82];
        const halfSpan = 6.55;

        [-1, 1].forEach((side) => {
          const [px, pz] = toW(side * halfSpan, 0);
          // Monumental fluted ivory-and-gold triumphal pier
          B.box('stone', 3.45, 0.92, 3.25, px, 0.46, pz, yaw, 0, 0, 0.34, marbleTrim);
          B.box('stone', 2.48, 6.65, 2.38, px, 4.15, pz, yaw, 0, 0, 0.30, ivory);
          // Vertical inlaid burnished-gold pilasters & glowing cyan chrono-conduit
          B.box('gold', 2.74, 0.28, 2.64, px, 2.35, pz, yaw, 0, 0, 0.5, null, false);
          B.box('gold', 2.74, 0.28, 2.64, px, 5.55, pz, yaw, 0, 0, 0.5, null, false);
          B.panel('crystalGlow', 0.28, 4.85, 2.52, px, 4.05, pz, yaw, 0, 0);
          // Gold cornice + tapered golden obelisk finial
          B.box('gold', 2.96, 0.42, 2.86, px, 7.62, pz, yaw, 0, 0, 0.5, null, false);
          B.cone('gold', 1.38, 2.65, 4, px, 9.15, pz, yaw + Math.PI * 0.25, 0.5);
          // Warm golden-cyan pier lantern sconce facing the highway
          const [lx, lz] = toW(side * (halfSpan - 1.55), 1.65);
          B.box('stone', 1.02, 1.48, 1.02, lx, 0.74, lz, yaw, 0, 0, 0.34, ivory);
          B.box('gold', 1.14, 0.18, 1.14, lx, 1.56, lz, yaw, 0, 0, 0.5, null, false);
          B.panel('windowGlow', 0.48, 0.72, 0.48, lx, 2.02, lz, yaw + 0.4, 0, 0);
          B.cone('gold', 0.46, 0.52, 4, lx, 2.64, lz, yaw + Math.PI * 0.25, 0.5);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 2.15, lz, 2.05, lanternTex, side > 0 ? 0.6 : 2.4);
          addPool(lx, lz, 6.4, CHRONO_GOLD, 0.09, -1.2);
          obs.push({ x: px, z: pz, r: 1.85 });
        });

        // Sweeping Golden Gear-Toothed Clockwork Arch spanning overhead + time-fractured floating keystone shards!
        const cSteps = 9;
        for (let i = 0; i < cSteps; i++) {
          const u = (i / (cSteps - 1)) * 2 - 1;
          const ax = u * (halfSpan - 0.95);
          const ay = 6.25 + Math.cos(u * Math.PI * 0.5) * 2.55;
          const tilt = -Math.sin(u * Math.PI * 0.5) * 0.44;
          const [wx, wz] = toW(ax, 0);
          // Leave subtle "time-shattered" floating gap on keystone (i=4) lifted slightly higher!
          const lift = i === 4 ? 0.78 : ((i === 3 || i === 5) ? 0.22 : 0);
          B.box('stone', 1.72, 1.08, 1.72, wx, ay + lift, wz, yaw, 0, tilt, 0.32, ivory, false);
          B.box('gold', 1.78, 0.26, 1.88, wx, ay + lift + 0.62, wz, yaw, 0, tilt, 0.5, null, false);
          // Projecting burnished-gold clockwork gear tooth radiating along the outer crest
          const [txW, tzW] = toW(ax + Math.sin(u * Math.PI * 0.5) * 0.42, 0);
          B.box('gold', 0.58, 0.72, 0.54, txW, ay + lift + 1.08, tzW, yaw, 0, tilt, 0.5, null, false);
        }
        // Rotating hovering golden astrolabe ring suspended in the arch crown!
        const hyA = wg ? wg.terrainHeight(cx, cz) : 0;
        const astroMat = new T.MeshStandardMaterial({ color: 0xf0c858, emissive: 0x6b4d12, emissiveIntensity: 0.52, roughness: 0.28, metalness: 0.75 });
        astroMat.userData.noTerrain = true;
        const astroRing = new T.Mesh(new T.TorusGeometry(1.85, 0.14, 8, low ? 18 : 28), astroMat);
        astroRing.position.set(cx - rec.cx, hyA + 7.25, cz - rec.cz);
        astroRing.rotation.y = yaw;
        astroRing.frustumCulled = false;
        extraMeshes.push(astroRing);
        this._chronoGears = this._chronoGears || [];
        this._chronoGears.push({ obj: astroRing, speed: 0.62, axis: 'z' });

        if (this.addFlameGlowSprite) this.addFlameGlowSprite(cx, 7.25, cz, 2.8, blueTex, 0.9);
        addPool(cx, cz, 6.8, SPECTRAL_TEAL, 0.09, -1.4);
        fairyZones.push([cx, hyA + 1.3, cz, 6.2, [1.0, 0.84, 0.36]]);
      }

      if (lm && lm.kind === 'cit_orrery') {
        // CHRONO CITADEL LANDMARK #2: Rotating Chrono Astrolabe Orrery Sanctuary
        const cx = rec.cx, cz = rec.cz;
        const roadPt = rec.anchor;
        const faceYaw = Math.atan2(roadPt.x - cx, roadPt.z - cz);
        const cosY = Math.cos(faceYaw), sinY = Math.sin(faceYaw);
        const toW = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
        const ivory = [1.08, 1.04, 0.94];
        const marbleTrim = [0.96, 0.92, 0.82];

        // Two-tier circular ivory-and-gold marble terrace (flat decagon face aligned flush with front stairs!)
        B.cyl('stone', 7.25, 7.85, 1.25, 10, cx, -0.20, cz, faceYaw + Math.PI * 0.1, 0, 0, 0.34, marbleTrim);
        B.cyl('gold', 6.26, 6.26, 0.12, 10, cx, 0.61, cz, faceYaw + Math.PI * 0.1, 0, 0, 0.5, null, false);
        B.cyl('stone', 6.08, 6.42, 0.44, 10, cx, 0.49, cz, faceYaw + Math.PI * 0.1, 0, 0, 0.30, ivory, false);
        addDaisSteps(B, toW, faceYaw, 'stone', ivory, 5.78, 7.10, 0.71, 3.6);

        // Central ivory-and-gold astronomical plinth + Multi-Ring Rotating Celestial Orrery!
        B.cyl('stone', 1.75, 2.25, 1.35, 8, cx, 1.25, cz, faceYaw, 0, 0, 0.32, ivory);
        B.cyl('gold', 1.88, 1.88, 0.18, 8, cx, 1.98, cz, faceYaw, 0, 0, 0.5, null, false);

        const hyO2 = wg ? wg.terrainHeight(cx, cz) : 0;
        const goldRingMat = new T.MeshStandardMaterial({ color: 0xf2ca5a, emissive: 0x6b4c10, emissiveIntensity: 0.48, roughness: 0.28, metalness: 0.78 });
        goldRingMat.userData.noTerrain = true;
        const orreryOuter = new T.Mesh(new T.TorusGeometry(3.15, 0.16, 8, low ? 20 : 32), goldRingMat);
        orreryOuter.position.set(cx - rec.cx, hyO2 + 5.65, cz - rec.cz);
        orreryOuter.rotation.set(0.42, faceYaw, 0);
        orreryOuter.frustumCulled = false;
        extraMeshes.push(orreryOuter);

        const orreryInner = new T.Mesh(new T.TorusGeometry(2.15, 0.14, 8, low ? 18 : 28), goldRingMat);
        orreryInner.position.set(cx - rec.cx, hyO2 + 5.65, cz - rec.cz);
        orreryInner.rotation.set(1.12, faceYaw + 0.5, 0.35);
        orreryInner.frustumCulled = false;
        extraMeshes.push(orreryInner);

        const coreMat2 = new T.MeshStandardMaterial({ color: 0x64faff, emissive: 0x26d8ee, emissiveIntensity: 1.55, roughness: 0.18, metalness: 0.2 });
        coreMat2.userData.noTerrain = true;
        const coreGem = new T.Mesh(new T.OctahedronGeometry(1.05, 0), coreMat2);
        coreGem.scale.set(0.82, 1.65, 0.82);
        coreGem.position.set(cx - rec.cx, hyO2 + 5.65, cz - rec.cz);
        coreGem.frustumCulled = false;
        extraMeshes.push(coreGem);

        this._chronoGears = this._chronoGears || [];
        this._chronoGears.push({ obj: orreryOuter, speed: 0.42, axis: 'y' });
        this._chronoGears.push({ obj: orreryInner, speed: -0.68, axis: 'z' });
        this._chronoGears.push({ obj: coreGem, speed: 0.95, axis: 'y' });

        if (this.addFlameGlowSprite) this.addFlameGlowSprite(cx, 5.65, cz, 3.6, blueTex, 0.8);
        addPool(cx, cz, 7.8, CHRONO_GOLD, 0.14, -1.5);
        obs.push({ x: cx, z: cz, r: 2.25 });

        // 4 fluted ivory-and-gold obelisk columns ringing the sanctuary terrace
        [-0.72, -0.24, 0.24, 0.72].forEach((aRel, k) => {
          const a = Math.PI + aRel * Math.PI * 0.60;
          const [px, pz] = toW(Math.sin(a) * 5.25, Math.cos(a) * 5.25);
          const pYaw = Math.atan2(cx - px, cz - pz);
          B.box('stone', 1.15, 0.55, 1.15, px, 0.92, pz, pYaw, 0, 0, 0.34, marbleTrim);
          B.cyl('stone', 0.42, 0.50, 3.85, 8, px, 3.08, pz, pYaw, 0, 0, 0.30, ivory);
          B.cyl('gold', 0.58, 0.58, 0.18, 8, px, 5.05, pz, pYaw, 0, 0, 0.5, null, false);
          B.cone('crystalGlow', 0.34, 0.95, 6, px, 5.65, pz, pYaw, 0.5);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(px, 5.65, pz, 1.55, blueTex, k * 1.3 + 0.4);
          addPool(px, pz, 4.8, SPECTRAL_TEAL, 0.14);
          obs.push({ x: px, z: pz, r: 0.78 });
        });
        fairyZones.push([cx, hyO2 + 1.4, cz, 5.8, [1.0, 0.86, 0.40]]);
      }

      const grp = B.buildGroup(rec.id || ('road_' + zid));
      extraMeshes.forEach((m) => grp.add(m));
      const poolMesh = buildLightPoolMesh(this, rec.cx, rec.cz, pools);
      if (poolMesh) grp.add(poolMesh);
      if (fireflyZones.length || fairyZones.length) {
        const atmoPts = buildAtmoPoints(this, rec.cx, rec.cz, null, fireflyZones.length ? fireflyZones : null, low, fairyZones.length ? fairyZones : null);
        if (atmoPts) grp.add(atmoPts);
      }
      const px = this.player ? this.player.pos.x : 0;
      const pz = this.player ? this.player.pos.z : 0;
      grp.visible = ((rec.cx - px) * (rec.cx - px) + (rec.cz - pz) * (rec.cz - pz)) <= 12100;
      this.scene.add(grp);
      this.worldProps.push(grp);
      return true;
    }
  });
})();
