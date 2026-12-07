/* =============================================================================
 * Chrono-Rift — Stylized Modular Settlement Architecture (Phase 1)
 *
 *  Replaces sparse/misaligned placeholder GLB houses & fences with cohesive,
 *  low-draw-call batched stylized architecture matching the Bastion & Outpost
 *  visual direction:
 *    • Ashenvale Bastion (Main Town): continuous buttressed crenellated stone
 *      curtain walls, 4 slate-roofed round corner watchtowers, twin-towered
 *      North & South vaulted gatehouses with raised portcullises & banners,
 *      camera-friendly stepped-low south parapet, Blacksmith Lodge + glowing
 *      Forge Hearth canopy, Cleric Sanctuary Chapel + crystal fountain + herb
 *      planter beds, guild cottages, striped market stalls, noticeboard,
 *      stepped Astral Portal dais, and warm lantern posts.
 *    • Frontier Timber Palisade Outposts (Phase 1: Meadows & Whisperwood):
 *      road-aware circular sharpened-log palisade with mossy stone embankment,
 *      interior rampart walkway, pitched-roof timber gatehouses with hanging
 *      lanterns & banners, 2 elevated shingle-roofed corner watchtowers with
 *      signal braziers, half-timber Garrison Lodge, striped Ranger Command Tent,
 *      crackling stone-ring campfire with wooden benches, field forge hearth,
 *      and stepped octagonal stone Waypoint Shrine dais.
 *
 *  Mobile & CrazyGames Optimization:
 *    • Zero external GLB downloads; ~10 shared procedural 256x256 canvas
 *      textures (<1.5 MB total VRAM) reused across every settlement.
 *    • Static geometry merged per material (~8–13 draw calls per settlement).
 *    • Baked vertex-color grounding AO + per-log/stone tonal variation.
 *    • Automatic 110m distance culling via worldProps & camera occluder cutaway.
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
    return isTouch() || (game && game.gfxQuality === 'low');
  }

  // Deterministic seeded PRNG for consistent hand-crafted variation across clients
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
  // 1. Shared Stylized Hand-Painted Procedural Texture Palette (256x256)
  // ---------------------------------------------------------------------------
  function mkCanvasTex(size, drawFn, opts) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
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

    // 1) Weathered medieval ashlar stone blocks
    const stoneTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#534c43';
      ctx.fillRect(0, 0, S, S);
      const rows = 8;
      const rh = S / rows;
      for (let r = 0; r < rows; r++) {
        const cols = 4;
        const off = (r % 2) * (S / (cols * 2));
        for (let c = -1; c <= cols; c++) {
          const bw = S / cols;
          const x = c * bw + off + 1.5;
          const y = r * rh + 1.5;
          const w = bw - 3;
          const h = rh - 3;
          const v = 156 + Math.floor((rng() - 0.5) * 32);
          const warm = Math.floor((rng() - 0.3) * 14);
          ctx.fillStyle = `rgb(${Math.min(245, v + warm)},${Math.min(240, v + Math.floor(warm * 0.5) - 4)},${Math.max(60, v - 14)})`;
          ctx.fillRect(x, y, w, h);
          // Hand-painted top light bevel & bottom shadow bevel
          ctx.fillStyle = 'rgba(255,248,230,0.18)';
          ctx.fillRect(x, y, w, Math.max(1.5, rh * 0.14));
          ctx.fillStyle = 'rgba(28,22,18,0.22)';
          ctx.fillRect(x, y + h - Math.max(1.5, rh * 0.14), w, Math.max(1.5, rh * 0.14));
          // Subtle speckled stone grain / moss fleck
          if (rng() < 0.24) {
            ctx.fillStyle = 'rgba(72,96,52,0.18)';
            ctx.fillRect(x + rng() * w * 0.5, y + h * 0.55, w * 0.35, h * 0.32);
          }
        }
      }
    }, { aniso });

    // 2) Darker dressed plinth / trim / buttress stone
    const stoneDarkTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#3c3732';
      ctx.fillRect(0, 0, S, S);
      const rows = 6;
      const rh = S / rows;
      for (let r = 0; r < rows; r++) {
        const cols = 3;
        const off = (r % 2) * (S / (cols * 2));
        for (let c = -1; c <= cols; c++) {
          const bw = S / cols;
          const x = c * bw + off + 1.5;
          const y = r * rh + 1.5;
          const w = bw - 3;
          const h = rh - 3;
          const v = 104 + Math.floor((rng() - 0.5) * 26);
          ctx.fillStyle = `rgb(${v + 4},${v},${v - 7})`;
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = 'rgba(240,235,220,0.13)';
          ctx.fillRect(x, y, w, Math.max(1.5, rh * 0.12));
          ctx.fillStyle = 'rgba(18,16,14,0.28)';
          ctx.fillRect(x, y + h - Math.max(1.5, rh * 0.14), w, Math.max(1.5, rh * 0.14));
        }
      }
    }, { aniso });

    // 3) Cool slate-blue scalloped roof shingles (Bastion towers & lodges)
    const slateTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#253142';
      ctx.fillRect(0, 0, S, S);
      const rows = 8, cols = 6;
      const rh = S / rows, cw = S / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + off + 1;
          const y = r * rh + 1;
          const tone = (rng() - 0.5) * 24;
          ctx.fillStyle = `rgb(${Math.round(70 + tone)},${Math.round(92 + tone)},${Math.round(120 + tone * 1.1)})`;
          ctx.fillRect(x, y, cw - 2, rh - 2);
          ctx.fillStyle = 'rgba(185,215,245,0.16)';
          ctx.fillRect(x, y, cw - 2, Math.max(1.5, rh * 0.16));
          ctx.fillStyle = 'rgba(12,18,28,0.34)';
          ctx.fillRect(x, y + rh - Math.max(2, rh * 0.2), cw - 2, Math.max(2, rh * 0.2));
        }
      }
    }, { aniso });

    // 4) Warm cedar shingles (Frontier outpost watchtowers, gatehouse & lodge)
    const shingleWarmTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#342215';
      ctx.fillRect(0, 0, S, S);
      const rows = 8, cols = 6;
      const rh = S / rows, cw = S / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + off + 1;
          const y = r * rh + 1;
          const tone = (rng() - 0.5) * 22;
          ctx.fillStyle = `rgb(${Math.round(118 + tone)},${Math.round(80 + tone * 0.8)},${Math.round(52 + tone * 0.6)})`;
          ctx.fillRect(x, y, cw - 2, rh - 2);
          ctx.fillStyle = 'rgba(255,220,175,0.14)';
          ctx.fillRect(x, y, cw - 2, Math.max(1.5, rh * 0.14));
          ctx.fillStyle = 'rgba(20,12,6,0.35)';
          ctx.fillRect(x, y + rh - Math.max(2, rh * 0.22), cw - 2, Math.max(2, rh * 0.22));
        }
      }
    }, { aniso });

    // 5) Medieval half-timbered cream plaster wall
    const plasterTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#d7c6a5';
      ctx.fillRect(0, 0, S, S);
      // Warm mottled stucco grain
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,248,230,0.12)' : 'rgba(130,104,74,0.10)';
        ctx.fillRect(rng() * S, rng() * S, S * (0.08 + rng() * 0.16), S * (0.06 + rng() * 0.12));
      }
      // Crisp dark-oak timber framing border + X cross-beam
      const b = Math.max(5, Math.round(S * 0.075));
      ctx.fillStyle = '#4e3320';
      ctx.fillRect(0, 0, S, b);
      ctx.fillRect(0, S - b, S, b);
      ctx.fillRect(0, 0, b, S);
      ctx.fillRect(S - b, 0, b, S);
      ctx.fillRect(0, Math.round(S * 0.48), S, Math.round(b * 0.82));
      ctx.fillRect(Math.round(S * 0.48), 0, Math.round(b * 0.82), S);
      // Diagonal brace
      ctx.strokeStyle = '#4e3320';
      ctx.lineWidth = Math.max(4, Math.round(S * 0.055));
      ctx.beginPath();
      ctx.moveTo(b, S - b);
      ctx.lineTo(S * 0.48, S * 0.5);
      ctx.moveTo(S - b, S - b);
      ctx.lineTo(S * 0.52, S * 0.5);
      ctx.stroke();
      // Subtle warm drop-shadow under top & middle beams
      ctx.fillStyle = 'rgba(42,26,14,0.18)';
      ctx.fillRect(b, b, S - b * 2, Math.max(2, b * 0.4));
      ctx.fillRect(b, Math.round(S * 0.48 + b * 0.82), S - b * 2, Math.max(2, b * 0.35));
    }, { aniso });

    // 6) Hand-painted oak/pine timber & palisade log grain
    const timberTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#6f4a2e';
      ctx.fillRect(0, 0, S, S);
      const planks = 6;
      const pw = S / planks;
      for (let i = 0; i < planks; i++) {
        const tone = (rng() - 0.5) * 24;
        ctx.fillStyle = `rgb(${Math.round(112 + tone)},${Math.round(74 + tone * 0.7)},${Math.round(45 + tone * 0.5)})`;
        ctx.fillRect(i * pw + 1, 0, pw - 2, S);
        // Dark seam between planks/bark ridges
        ctx.fillStyle = 'rgba(26,15,8,0.45)';
        ctx.fillRect(i * pw, 0, 1.5, S);
        // Longitudinal wood grain streaks
        for (let g = 0; g < 6; g++) {
          ctx.fillStyle = g % 2 ? 'rgba(255,220,175,0.08)' : 'rgba(30,18,10,0.14)';
          ctx.fillRect(i * pw + 2 + rng() * (pw - 5), rng() * S * 0.3, Math.max(1, pw * 0.14), S * (0.4 + rng() * 0.5));
        }
      }
    }, { aniso });

    // 7) Striped woven canvas (Navy-Cream & Crimson-Cream)
    const mkCanvasStripe = (hexA, hexB) => mkCanvasTex(sz, (ctx, S) => {
      const stripes = 6;
      const sw = S / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? hexA : hexB;
        ctx.fillRect(i * sw, 0, sw + 0.5, S);
      }
      // Subtle cloth weave shading
      ctx.fillStyle = 'rgba(20,16,12,0.14)';
      ctx.fillRect(0, S * 0.86, S, S * 0.14);
      for (let y = 0; y < S; y += 6) {
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        ctx.fillRect(0, y, S, 1.5);
      }
    }, { aniso });
    const canvasNavyTex = mkCanvasStripe('#283b62', '#e7dbc0');
    const canvasCrimsonTex = mkCanvasStripe('#9e332a', '#eadec4');

    // 8) Warm glowing leaded window panes
    const windowTex = mkCanvasTex(sz, (ctx, S) => {
      const gr = ctx.createRadialGradient(S * 0.5, S * 0.45, S * 0.05, S * 0.5, S * 0.5, S * 0.65);
      gr.addColorStop(0, '#fff5cc');
      gr.addColorStop(0.55, '#ffbe55');
      gr.addColorStop(1, '#c96f1d');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, S, S);
      // Dark timber frame & leaded mullions
      const f = Math.max(4, Math.round(S * 0.09));
      ctx.fillStyle = '#3d2718';
      ctx.fillRect(0, 0, S, f);
      ctx.fillRect(0, S - f, S, f);
      ctx.fillRect(0, 0, f, S);
      ctx.fillRect(S - f, 0, f, S);
      const m = Math.max(2, Math.round(S * 0.045));
      ctx.fillRect(S * 0.5 - m * 0.5, 0, m, S);
      ctx.fillRect(0, S * 0.5 - m * 0.5, S, m);
    }, { aniso, clampS: true, clampT: true });

    // 9) Royal Navy & Gold Ashenvale Banner
    const bannerTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#203258';
      ctx.fillRect(0, 0, S, S);
      const pad = Math.round(S * 0.09);
      ctx.strokeStyle = '#dfae49';
      ctx.lineWidth = Math.max(3, Math.round(S * 0.05));
      ctx.strokeRect(pad, pad, S - pad * 2, S - pad * 2);
      // Stylized golden star/sun crest in center
      ctx.fillStyle = '#f2c863';
      ctx.beginPath();
      const cx = S * 0.5, cy = S * 0.46;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? S * 0.22 : S * 0.09;
        const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }, { aniso, clampS: true, clampT: true });

    // 10) Noticeboard parchment flyers texture
    const noticeTex = mkCanvasTex(sz, (ctx, S) => {
      ctx.fillStyle = '#5c3d26';
      ctx.fillRect(0, 0, S, S);
      const notes = [
        [0.10, 0.14, 0.24, 0.30, '#ead8b4'],
        [0.40, 0.12, 0.22, 0.28, '#f0e2c2'],
        [0.68, 0.18, 0.22, 0.32, '#e2cca0'],
        [0.14, 0.54, 0.26, 0.30, '#efe0be'],
        [0.48, 0.50, 0.28, 0.32, '#e8d4ad']
      ];
      notes.forEach(([nx, ny, nw, nh, col]) => {
        ctx.fillStyle = col;
        ctx.fillRect(nx * S, ny * S, nw * S, nh * S);
        ctx.fillStyle = '#59422b';
        for (let l = 0; l < 4; l++) {
          ctx.fillRect((nx + 0.03) * S, (ny + 0.07 + l * 0.05) * S, (nw - 0.06) * S, Math.max(1.5, S * 0.015));
        }
        ctx.fillStyle = '#b6342a';
        ctx.fillRect((nx + nw * 0.45) * S, (ny + 0.02) * S, Math.max(2, S * 0.03), Math.max(2, S * 0.03));
      });
    }, { aniso, clampS: true, clampT: true });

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
      iron: mkMat({ color: 0x2c313b, roughness: 0.44, metalness: 0.62 }),
      gold: mkMat({ color: 0xdfb24c, roughness: 0.36, metalness: 0.58 }),
      canvasNavy: mkMat({ map: canvasNavyTex, roughness: 0.92, side: T.DoubleSide }),
      canvasCrimson: mkMat({ map: canvasCrimsonTex, roughness: 0.92, side: T.DoubleSide }),
      windowGlow: mkMat({ map: windowTex, emissive: 0xffa63a, emissiveMap: windowTex, emissiveIntensity: 1.15, roughness: 0.35 }),
      emberGlow: mkMat({ color: 0xff7b1c, emissive: 0xff5a10, emissiveIntensity: 1.55, roughness: 0.45 }),
      crystalGlow: mkMat({ color: 0x52f2de, emissive: 0x20ccb8, emissiveIntensity: 1.25, roughness: 0.22, metalness: 0.15 }),
      banner: mkMat({ map: bannerTex, roughness: 0.85, side: T.DoubleSide }),
      notice: mkMat({ map: noticeTex, roughness: 0.90 }),
      foliage: mkMat({ color: 0x4b8f3e, roughness: 0.88 })
    };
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
    const pos = non.attributes.position;
    const nrm = non.attributes.normal;
    const uv = non.attributes.uv;
    const s = uvScale || 0.38;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i));
      if (ny > 0.7) {
        uv.setXY(i, (x + w * 0.5) * s, (z + d * 0.5) * s);
      } else if (nx > 0.7) {
        uv.setXY(i, (z + d * 0.5) * s, (y + h * 0.5) * s);
      } else {
        uv.setXY(i, (x + w * 0.5) * s, (y + h * 0.5) * s);
      }
    }
    uv.needsUpdate = true;
    if (g !== non) g.dispose();
    return non;
  }

  function makeGableRoofGeo(w, h, d, uvScale) {
    // Triangular prism ridge running along Z: width w (X), peak height h (Y: 0..h), length d (Z: -d/2..+d/2)
    const hw = w * 0.5, hd = d * 0.5;
    const slopeLen = Math.hypot(hw, h);
    const s = uvScale || 0.42;
    const P = [], UV = [];
    const tri = (ax, ay, az, au, av, bx, by, bz, bu, bv, cx, cy, cz, cu, cv) => {
      P.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      UV.push(au, av, bu, bv, cu, cv);
    };
    // Left roof slope (-X)
    tri(-hw, 0, -hd, 0, 0,  -hw, 0, hd, d * s, 0,  0, h, hd, d * s, slopeLen * s);
    tri(-hw, 0, -hd, 0, 0,  0, h, hd, d * s, slopeLen * s,  0, h, -hd, 0, slopeLen * s);
    // Right roof slope (+X)
    tri(hw, 0, hd, 0, 0,  hw, 0, -hd, d * s, 0,  0, h, -hd, d * s, slopeLen * s);
    tri(hw, 0, hd, 0, 0,  0, h, -hd, d * s, slopeLen * s,  0, h, hd, 0, slopeLen * s);
    // Bottom eaves cap (prevents hollow underside from low angles)
    tri(-hw, 0, -hd, 0, 0,  hw, 0, -hd, w * s, 0,  hw, 0, hd, w * s, d * s);
    tri(-hw, 0, -hd, 0, 0,  hw, 0, hd, w * s, d * s,  -hw, 0, hd, 0, d * s);

    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2));
    g.computeVertexNormals();
    return g;
  }

  function makeGableEndGeo(w, h, d, uvScale) {
    // Front (+Z) & back (-Z) triangular gable walls sitting cleanly under makeGableRoofGeo
    const hw = w * 0.5, hd = d * 0.5;
    const s = uvScale || 0.36;
    const P = [], UV = [];
    // Front (+Z)
    P.push(-hw, 0, hd,  hw, 0, hd,  0, h, hd);
    UV.push(0, 0,  w * s, 0,  hw * s, h * s);
    // Back (-Z)
    P.push(hw, 0, -hd,  -hw, 0, -hd,  0, h, -hd);
    UV.push(0, 0,  w * s, 0,  hw * s, h * s);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2));
    g.computeVertexNormals();
    return g;
  }

  class GeoBatcher {
    constructor(mats, originX, originZ) {
      this.mats = mats;
      this.ox = originX || 0;
      this.oz = originZ || 0;
      this.buckets = {};
    }

    _bucket(key) {
      return this.buckets[key] || (this.buckets[key] = { p: [], n: [], u: [], c: [] });
    }

    pushGeo(matKey, geo, wx, wy, wz, ry = 0, rx = 0, rz = 0, tint = null, groundAO = true) {
      const non = geo.index ? geo.toNonIndexed() : geo;
      const pos = non.attributes.position;
      const nrm = non.attributes.normal;
      const uv = non.attributes.uv;
      _eul.set(rx, ry, rz, 'YXZ');
      _quat.setFromEuler(_eul);
      _trn.set(wx - this.ox, wy, wz - this.oz);
      _scl.set(1, 1, 1);
      _mat4.compose(_trn, _quat, _scl);
      _nmat.getNormalMatrix(_mat4);

      const B = this._bucket(matKey);
      const tr = tint ? tint[0] : 1, tg = tint ? tint[1] : 1, tb = tint ? tint[2] : 1;
      for (let i = 0; i < pos.count; i++) {
        _posV.fromBufferAttribute(pos, i).applyMatrix4(_mat4);
        _nrmV.fromBufferAttribute(nrm, i).applyMatrix3(_nmat).normalize();
        B.p.push(_posV.x, _posV.y, _posV.z);
        B.n.push(_nrmV.x, _nrmV.y, _nrmV.z);
        B.u.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
        // Subtle hand-painted ambient occlusion near ground & slight warm skylight bounce
        const ao = groundAO ? Math.min(1.0, 0.72 + Math.max(0, _posV.y) * 0.26) : 1.0;
        const sky = 0.94 + Math.max(0, _nrmV.y) * 0.08;
        B.c.push(tr * ao * sky, tg * ao * sky, tb * ao * sky);
      }
      if (non !== geo) non.dispose();
    }

    box(matKey, w, h, d, wx, wy, wz, ry = 0, rx = 0, rz = 0, uvScale = 0.36, tint = null, groundAO = true) {
      const g = makeBoxWorldUV(w, h, d, uvScale);
      this.pushGeo(matKey, g, wx, wy, wz, ry, rx, rz, tint, groundAO);
      g.dispose();
    }

    // Fit full-texture box (for banners, glowing windows, noticeboard faces)
    panel(matKey, w, h, d, wx, wy, wz, ry = 0, rx = 0, rz = 0, tint = null, groundAO = false) {
      const g = new T.BoxGeometry(w, h, d);
      this.pushGeo(matKey, g, wx, wy, wz, ry, rx, rz, tint, groundAO);
      g.dispose();
    }

    cyl(matKey, rTop, rBot, h, segs, wx, wy, wz, ry = 0, rx = 0, rz = 0, uvScale = 0.34, tint = null, groundAO = true) {
      const g = new T.CylinderGeometry(rTop, rBot, h, segs);
      const uv = g.attributes.uv;
      const circ = Math.max(rTop, rBot) * Math.PI * 2;
      const su = Math.max(1, Math.round(circ * uvScale));
      const sv = Math.max(1, h * uvScale);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
      this.pushGeo(matKey, g, wx, wy, wz, ry, rx, rz, tint, groundAO);
      g.dispose();
    }

    cone(matKey, r, h, segs, wx, wy, wz, ry = 0, uvScale = 0.42, tint = null) {
      const g = new T.ConeGeometry(r, h, segs);
      const uv = g.attributes.uv;
      const su = Math.max(2, Math.round(r * Math.PI * 2 * uvScale));
      const sv = Math.max(1, h * uvScale);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
      this.pushGeo(matKey, g, wx, wy, wz, ry, 0, 0, tint, false);
      g.dispose();
    }

    gableRoof(matKey, gableMatKey, w, h, d, overhang, wx, wy, wz, ry = 0, uvScale = 0.42) {
      const rg = makeGableRoofGeo(w + overhang * 2, h, d + overhang * 2, uvScale);
      this.pushGeo(matKey, rg, wx, wy, wz, ry, 0, 0, null, false);
      rg.dispose();
      if (gableMatKey) {
        const eg = makeGableEndGeo(w, h - 0.04, d, 0.36);
        this.pushGeo(gableMatKey, eg, wx, wy, wz, ry, 0, 0, null, false);
        eg.dispose();
      }
    }

    buildGroup(name) {
      const group = new T.Group();
      group.name = name || 'settlement_arch';
      group.position.set(this.ox, 0, this.oz);
      Object.keys(this.buckets).forEach((k) => {
        const B = this.buckets[k];
        if (!B.p.length || !this.mats[k]) return;
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(B.p, 3));
        geo.setAttribute('normal', new T.Float32BufferAttribute(B.n, 3));
        geo.setAttribute('uv', new T.Float32BufferAttribute(B.u, 2));
        geo.setAttribute('color', new T.Float32BufferAttribute(B.c, 3));
        geo.computeBoundingSphere();
        const mesh = new T.Mesh(geo, this.mats[k]);
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false; // parent group handles 110m distance culling cleanly
        group.add(mesh);
      });
      return group;
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Modular Architectural Component Helpers
  // ---------------------------------------------------------------------------
  function addStoneCurtainWall(B, obstacles, x1, z1, x2, z2, opts) {
    const o = opts || {};
    const h = o.height || 4.6;
    const thick = o.thick || 1.7;
    const low = !!o.low;
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.8) return;
    const ang = Math.atan2(dx, dz); // local +Z runs along wall from p1 -> p2
    const mx = (x1 + x2) * 0.5, mz = (z1 + z2) * 0.5;
    const nx = dz / len, nz = -dx / len; // perpendicular outward/inward vector
    const inSign = o.inwardSign || 1;

    // 1) Tapered dark-stone base plinth
    B.box('stoneDark', thick + 0.42, 0.78, len + 0.1, mx, 0.39, mz, ang, 0, 0, 0.35);
    // 2) Main ashlar curtain masonry wall
    B.box('stone', thick, h, len, mx, h * 0.5, mz, ang, 0, 0, 0.35);
    // 3) Top parapet molding cornice
    B.box('stoneDark', thick + 0.34, 0.34, len + 0.12, mx, h + 0.14, mz, ang, 0, 0, 0.36);

    // 4) Alternating crenellated merlons along outer top edge
    const mStep = low ? 2.2 : 1.85;
    const mCount = Math.max(2, Math.floor(len / mStep));
    const actualStep = len / mCount;
    for (let i = 0; i < mCount; i++) {
      const f = (i + 0.5) / mCount;
      const px = x1 + dx * f - nx * inSign * (thick * 0.32);
      const pz = z1 + dz * f - nz * inSign * (thick * 0.32);
      const mw = actualStep * 0.56;
      B.box('stone', 0.62, 0.85, mw, px, h + 0.72, pz, ang, 0, 0, 0.38, null, false);
      B.box('stoneDark', 0.74, 0.18, mw + 0.12, px, h + 1.20, pz, ang, 0, 0, 0.38, null, false);
    }

    // 5) Exterior stone buttresses spaced evenly along the wall
    const bCount = Math.max(1, Math.floor(len / 5.4));
    for (let i = 1; i <= bCount; i++) {
      const f = i / (bCount + 1);
      const bx = x1 + dx * f - nx * inSign * (thick * 0.55);
      const bz = z1 + dz * f - nz * inSign * (thick * 0.55);
      B.box('stoneDark', 0.88, h * 0.78, 0.96, bx, h * 0.39, bz, ang, 0, 0, 0.36);
      B.box('stoneDark', 0.72, 0.35, 0.84, bx, h * 0.82, bz, ang, 0, 0, 0.36, null, false);
    }

    // 6) Interior timber wall-walk ledge & braces (for full-height walls)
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

    // 7) Smooth circle colliders along wall so players/mobs cannot clip through
    if (obstacles) {
      const cStep = 2.4;
      const cN = Math.max(1, Math.ceil(len / cStep));
      for (let i = 0; i <= cN; i++) {
        const f = i / cN;
        obstacles.push({ x: x1 + dx * f, z: z1 + dz * f, r: thick * 0.68 });
      }
    }
  }

  function addCornerWatchtower(B, obstacles, x, z, opts) {
    const low = opts && opts.low;
    const segs = low ? 10 : 14;
    const r = (opts && opts.radius) || 3.1;
    const h = (opts && opts.height) || 7.6;
    const coneH = 4.4;

    // Tapered foundation plinth + main cylindrical stone body
    B.cyl('stoneDark', r + 0.18, r + 0.48, 1.35, segs, x, 0.675, z, 0, 0, 0, 0.34);
    B.cyl('stone', r, r + 0.12, h, segs, x, h * 0.5, z, 0, 0, 0, 0.33);
    // Stone belt course & upper machicolation collar
    B.cyl('stoneDark', r + 0.28, r + 0.14, 0.42, segs, x, h * 0.56, z, 0, 0, 0, 0.36, null, false);
    B.cyl('stoneDark', r + 0.48, r + 0.12, 0.78, segs, x, h + 0.18, z, 0, 0, 0, 0.36, null, false);
    B.cyl('stone', r + 0.46, r + 0.46, 0.92, segs, x, h + 0.96, z, 0, 0, 0, 0.36, null, false);

    // Conical blue-slate spire roof seated flush on parapet + golden spire finial
    B.cone('slate', r + 0.85, coneH, segs, x, h + 1.32 + coneH * 0.5, z, 0, 0.42);
    B.cyl('gold', 0.08, 0.22, 0.95, 6, x, h + 1.32 + coneH + 0.32, z, 0, 0, 0, 0.5, null, false);

    // 4 warm glowing arched tower windows facing outward & inward
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI * 0.5) + Math.PI * 0.25;
      const wx = x + Math.sin(a) * (r + 0.08);
      const wz = z + Math.cos(a) * (r + 0.08);
      B.box('stoneDark', 0.95, 1.48, 0.22, wx, h * 0.76, wz, a, 0, 0, 0.4, null, false);
      B.panel('windowGlow', 0.66, 1.12, 0.28, wx, h * 0.76, wz, a, 0, 0);
    }

    if (obstacles) obstacles.push({ x, z, r: r + 0.35 });
  }

  function addBastionGatehouse(B, obstacles, gx, gz, spanW, yaw, opts) {
    const o = opts || {};
    const towerW = o.towerW || 3.8;
    const towerH = o.towerH || 7.0;
    const clearH = o.clearH || 4.35;
    const halfSpan = spanW * 0.5;
    const tOff = halfSpan + towerW * 0.5;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => [gx + lx * cosY + lz * sinY, gz - lx * sinY + lz * cosY];

    // Twin flanking square crenellated gatehouse towers
    [-1, 1].forEach((side) => {
      const [tx, tz] = toWorld(side * tOff, 0);
      // Battered plinth + shaft + overhanging battlement crown
      B.box('stoneDark', towerW + 0.55, 1.15, towerW + 0.55, tx, 0.575, tz, yaw, 0, 0, 0.34);
      B.box('stone', towerW, towerH, towerW, tx, towerH * 0.5, tz, yaw, 0, 0, 0.34);
      B.box('stoneDark', towerW + 0.45, 0.55, towerW + 0.45, tx, towerH + 0.15, tz, yaw, 0, 0, 0.36, null, false);
      // 8 crenellated corner/side merlons atop each square gate tower
      const mw = 0.85, mOff = towerW * 0.5 + 0.02;
      [[-mOff, -mOff], [0, -mOff], [mOff, -mOff], [-mOff, mOff], [0, mOff], [mOff, mOff], [-mOff, 0], [mOff, 0]].forEach(([mx, mz]) => {
        const [wx, wz] = toWorld(side * tOff + mx, mz);
        B.box('stone', mw, 0.88, mw, wx, towerH + 0.82, wz, yaw, 0, 0, 0.4, null, false);
        B.box('stoneDark', mw + 0.12, 0.16, mw + 0.12, wx, towerH + 1.30, wz, yaw, 0, 0, 0.4, null, false);
      });
      // Glowing slit window + royal navy-gold heraldic banner on front & back faces
      [-1, 1].forEach((face) => {
        const [bx, bz] = toWorld(side * tOff, face * (towerW * 0.5 + 0.16));
        B.panel('banner', 1.35, 3.05, 0.08, bx, 3.75, bz, yaw, 0, 0);
        B.box('gold', 1.58, 0.14, 0.16, bx, 5.32, bz, yaw, 0, 0, 0.5, null, false);
        const [wx, wz] = toWorld(side * tOff, face * (towerW * 0.5 + 0.05));
        B.panel('windowGlow', 0.52, 0.92, 0.18, wx, 6.05, wz, yaw, 0, 0);
      });
      if (obstacles) obstacles.push({ x: tx, z: tz, r: towerW * 0.58 });
    });

    // Vaulted overhead gatehouse bridge spanning cleanly above clearH (walkable!)
    const bridgeH = 1.95;
    const bridgeD = 2.6;
    const [bx, bz] = toWorld(0, 0);
    B.box('stone', spanW + 0.6, bridgeH, bridgeD, bx, clearH + bridgeH * 0.5 + 0.35, bz, yaw, 0, 0, 0.34, null, false);
    B.box('stoneDark', spanW + 0.8, 0.34, bridgeD + 0.36, bx, clearH + bridgeH + 0.42, bz, yaw, 0, 0, 0.36, null, false);
    // Arch haunch spandrels (carving an unmistakable rounded archway opening!)
    const archSteps = 5;
    for (let i = 0; i < archSteps; i++) {
      const frac = i / (archSteps - 1); // 0 at sides -> 1 near top
      const ax = (halfSpan - 0.35) * (1 - frac * 0.58);
      const ah = 1.15 * (1 - frac * 0.62);
      const ay = clearH - ah * 0.42 + frac * 0.38;
      [-1, 1].forEach((side) => {
        const [sx, sz] = toWorld(side * ax, 0);
        B.box('stoneDark', 0.95, ah, bridgeD + 0.18, sx, ay, sz, yaw, 0, side * 0.32 * frac, 0.38, null, false);
      });
    }
    // Golden keystone crest on both gate faces + crenellations atop bridge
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
    // Raised wrought-iron portcullis grate tucked high under the arch (clear walk clearance!)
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
    const w = o.w || 6.4;
    const d = o.d || 8.2;
    const hBase = o.hBase || 1.45;
    const hUpper = o.hUpper || 2.35;
    const roofH = o.roofH || 2.9;
    const roofMat = o.roofMat || 'slate';
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => [x + lx * cosY + lz * sinY, z - lx * sinY + lz * cosY];

    // 1) Stone foundation story
    B.box('stoneDark', w + 0.32, 0.42, d + 0.32, x, 0.21, z, yaw, 0, 0, 0.36);
    B.box('stone', w, hBase, d, x, hBase * 0.5, z, yaw, 0, 0, 0.35);
    // 2) Slightly overhanging half-timber plaster upper story (classic medieval silhouette!)
    const uw = w + 0.28, ud = d + 0.28;
    B.box('plaster', uw, hUpper, ud, x, hBase + hUpper * 0.5, z, yaw, 0, 0, 0.28);
    // Timber horizontal belt beam & corner posts
    B.box('timber', uw + 0.14, 0.24, ud + 0.14, x, hBase + 0.06, z, yaw, 0, 0, 0.42, null, false);
    // 3) Exactly aligned pitched gable roof + plaster gable end triangles
    const roofY = hBase + hUpper;
    B.gableRoof(roofMat, 'plaster', uw, roofH, ud, 0.58, x, roofY, z, yaw, 0.44);
    // Timber ridgepole cap along roof peak
    B.box('timber', 0.26, 0.24, ud + 1.24, x, roofY + roofH + 0.04, z, yaw, 0, 0, 0.45, null, false);

    // 4) Heavy arched wooden doorway + stone entry stoop on front (+Z toward plaza)
    const [dx, dz] = toWorld(0, d * 0.5 + 0.14);
    const [stx, stz] = toWorld(0, d * 0.5 + 0.55);
    const [hdx, hdz] = toWorld(0.45, d * 0.5 + 0.24);
    B.box('stoneDark', 2.2, 0.26, 1.05, stx, 0.13, stz, yaw, 0, 0, 0.4);
    B.box('timber', 1.65, 2.35, 0.24, dx, 1.25, dz, yaw, 0, 0, 0.45);
    B.box('iron', 0.16, 0.16, 0.22, hdx, 1.15, hdz, yaw, 0, 0, 0.5, null, false);

    // 5) Warm glowing amber windows on front, sides, and upper gable
    const winSpots = [
      [-w * 0.28, hBase + 1.15, ud * 0.5 + 0.04, yaw],
      [w * 0.28, hBase + 1.15, ud * 0.5 + 0.04, yaw],
      [0, roofY + roofH * 0.42, ud * 0.5 + 0.04, yaw],
      [uw * 0.5 + 0.04, hBase + 1.15, -d * 0.22, yaw + Math.PI * 0.5],
      [uw * 0.5 + 0.04, hBase + 1.15, d * 0.22, yaw + Math.PI * 0.5],
      [-uw * 0.5 - 0.04, hBase + 1.15, -d * 0.22, yaw - Math.PI * 0.5],
      [-uw * 0.5 - 0.04, hBase + 1.15, d * 0.22, yaw - Math.PI * 0.5]
    ];
    winSpots.forEach(([lx, ly, lz, wyaw]) => {
      const [wx, wz] = toWorld(lx, lz);
      B.panel('windowGlow', 0.95, 1.05, 0.16, wx, ly, wz, wyaw, 0, 0);
      B.box('timber', 1.12, 0.16, 0.26, wx, ly - 0.56, wz, wyaw, 0, 0, 0.45, null, false);
    });

    // 6) Optional stone chimney stack
    if (o.chimney !== false) {
      const [cx, cz] = toWorld(-w * 0.34, -d * 0.26);
      const chH = roofY + roofH + 1.25;
      B.box('stone', 1.28, chH, 1.28, cx, chH * 0.5, cz, yaw, 0, 0, 0.36);
      B.box('stoneDark', 1.54, 0.28, 1.54, cx, chH + 0.12, cz, yaw, 0, 0, 0.4, null, false);
    }

    // 7) Optional Cleric Chapel Bell-Spire Belfry
    if (o.spire) {
      const [sx, sz] = toWorld(0, d * 0.18);
      const spY = roofY + roofH - 0.35;
      B.box('timber', 2.05, 1.85, 2.05, sx, spY + 0.92, sz, yaw, 0, 0, 0.42, null, false);
      B.panel('windowGlow', 1.25, 1.15, 2.12, sx, spY + 0.92, sz, yaw, 0, 0);
      B.panel('windowGlow', 2.12, 1.15, 1.25, sx, spY + 0.92, sz, yaw, 0, 0);
      B.cone('slate', 1.72, 2.85, 4, sx, spY + 1.85 + 1.42, sz, yaw + Math.PI * 0.25, 0.44);
      B.cyl('gold', 0.06, 0.16, 0.85, 6, sx, spY + 4.95, sz, 0, 0, 0, 0.5, null, false);
    }

    // 8) Optional Blacksmith Open Forge Hearth & Timber Awning (extends out front +Z!)
    if (o.forge) {
      const [ax, az] = toWorld(0, d * 0.5 + 1.85);
      // Sloped awning roof + 2 front oak posts
      B.box('slate', w * 0.88, 0.22, 3.6, ax, 3.15, az, yaw, 0.24, 0, 0.42, null, false);
      [-1, 1].forEach((side) => {
        const [px, pz] = toWorld(side * (w * 0.38), d * 0.5 + 3.25);
        B.box('timber', 0.28, 2.85, 0.28, px, 1.42, pz, yaw, 0, 0, 0.45);
      });
      // Glowing stone forge hearth tucked on left side of forge porch
      const [fx, fz] = toWorld(-w * 0.24, d * 0.5 + 1.45);
      const [fhx, fhz] = toWorld(-w * 0.24, d * 0.5 + 1.25);
      B.box('stone', 2.05, 1.25, 1.75, fx, 0.625, fz, yaw, 0, 0, 0.38);
      B.box('stoneDark', 1.85, 1.85, 1.45, fhx, 2.15, fhz, yaw, 0, 0, 0.38, null, false);
      B.box('emberGlow', 1.22, 0.36, 0.98, fx, 1.32, fz, yaw, 0, 0, 0.5, null, false);
      // Stacked firewood logs next to hearth
      for (let l = 0; l < 3; l++) {
        const [lx, lz] = toWorld(w * 0.30, d * 0.5 + 1.1 + l * 0.28);
        B.cyl('timber', 0.14, 0.14, 1.3, 6, lx, 0.16 + (l === 1 ? 0.22 : 0), lz, yaw, Math.PI * 0.5, 0, 0.45);
      }
    }

    if (obstacles) {
      // Two overlapping circles match rectangular footprint cleanly
      const span = Math.max(0, (d - w) * 0.36);
      if (span > 0.6) {
        const [a1, b1] = toWorld(0, -span);
        const [a2, b2] = toWorld(0, span);
        obstacles.push({ x: a1, z: b1, r: w * 0.54 });
        obstacles.push({ x: a2, z: b2, r: w * 0.54 });
      } else {
        obstacles.push({ x, z, r: Math.max(w, d) * 0.52 });
      }
    }
  }

  function addMarketStall(B, obstacles, x, z, yaw, matKey) {
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => [x + lx * cosY + lz * sinY, z - lx * sinY + lz * cosY];
    // Timber counter & 4 corner awning poles
    B.box('timber', 3.4, 0.96, 1.55, x, 0.48, z, yaw, 0, 0, 0.45);
    B.box('stoneDark', 3.52, 0.14, 1.66, x, 0.98, z, yaw, 0, 0, 0.45, null, false);
    [[-1.58, -0.68], [1.58, -0.68], [-1.58, 0.68], [1.58, 0.68]].forEach(([px, pz]) => {
      const [wx, wz] = toWorld(px, pz);
      const ph = pz < 0 ? 2.75 : 2.38;
      B.box('timber', 0.18, ph, 0.18, wx, ph * 0.5, wz, yaw, 0, 0, 0.45);
    });
    // Sloped striped canvas canopy + front scalloped valance
    B.box(matKey || 'canvasNavy', 3.85, 0.14, 2.35, x, 2.66, z, yaw, 0.22, 0, 0.32, null, false);
    const [vx, vz] = toWorld(0, 1.12);
    B.box(matKey || 'canvasNavy', 3.85, 0.38, 0.08, vx, 2.26, vz, yaw, 0, 0, 0.32, null, false);
    // Goods crates sitting on counter
    const [c1x, c1z] = toWorld(-0.85, 0.05);
    const [c2x, c2z] = toWorld(0.75, -0.05);
    B.box('timber', 0.72, 0.44, 0.62, c1x, 1.24, c1z, yaw + 0.18, 0, 0, 0.55, [1.1, 0.95, 0.8], false);
    B.box('foliage', 0.58, 0.26, 0.48, c1x, 1.50, c1z, yaw + 0.18, 0, 0, 0.55, [1.15, 0.82, 0.42], false);
    B.box('timber', 0.78, 0.48, 0.64, c2x, 1.26, c2z, yaw - 0.12, 0, 0, 0.55, [0.95, 0.85, 0.75], false);
    if (obstacles) obstacles.push({ x, z, r: 1.85 });
  }

  function addStreetLantern(B, game, x, z, glowTex, phase, armYaw = 0) {
    const dx = Math.cos(armYaw), dz = -Math.sin(armYaw);
    B.box('stoneDark', 0.58, 0.45, 0.58, x, 0.225, z, 0, 0, 0, 0.45);
    B.box('timber', 0.22, 3.15, 0.22, x, 1.80, z, 0, 0, 0, 0.45);
    B.box('iron', 0.85, 0.12, 0.14, x + dx * 0.36, 3.30, z + dz * 0.36, armYaw, 0, 0, 0.5, null, false);
    B.panel('windowGlow', 0.34, 0.46, 0.34, x + dx * 0.68, 2.98, z + dz * 0.68, armYaw, 0, 0);
    B.cone('iron', 0.32, 0.24, 4, x + dx * 0.68, 3.32, z + dz * 0.68, armYaw + Math.PI * 0.25, 0.5);
    if (game && game.addFlameGlowSprite && glowTex) {
      game.addFlameGlowSprite(x + dx * 0.68, 2.98, z + dz * 0.68, 1.35, glowTex, phase || 0);
    }
  }

  function addCampfireAndBenches(B, game, obstacles, x, z, glowTex, phase) {
    // Ring of 8 mossy stones around glowing ember bed + crossed firewood logs
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      B.cyl('stoneDark', 0.24, 0.32, 0.34, 6, x + Math.cos(a) * 0.92, 0.17, z + Math.sin(a) * 0.92, a, 0, 0, 0.45);
    }
    B.cyl('emberGlow', 0.68, 0.82, 0.18, 8, x, 0.10, z, 0, 0, 0, 0.5, null, false);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI + 0.25;
      B.cyl('timber', 0.11, 0.13, 1.25, 6, x, 0.24, z, a, Math.PI * 0.42, 0, 0.45, [0.75, 0.62, 0.52]);
    }
    // 4 rustic log benches arranged cleanly around the fire
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI * 0.5) + Math.PI * 0.25;
      const bx = x + Math.cos(a) * 2.55, bz = z + Math.sin(a) * 2.55;
      const byaw = Math.atan2(-Math.cos(a), -Math.sin(a));
      B.box('timber', 1.95, 0.18, 0.48, bx, 0.48, bz, byaw, 0, 0, 0.48, null, false);
      const sx = -Math.sin(a) * 0.72, sz = Math.cos(a) * 0.72;
      B.box('timber', 0.24, 0.42, 0.36, bx + sx, 0.21, bz + sz, byaw, 0, 0, 0.48);
      B.box('timber', 0.24, 0.42, 0.36, bx - sx, 0.21, bz - sz, byaw, 0, 0, 0.48);
    }
    if (game && game.addFlameGlowSprite && glowTex) {
      game.addFlameGlowSprite(x, 0.95, z, 2.35, glowTex, phase || 0.7);
    }
    if (obstacles) obstacles.push({ x, z, r: 1.25 });
  }

  function addRangerTent(B, obstacles, x, z, yaw, game, glowTex) {
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => [x + lx * cosY + lz * sinY, z - lx * sinY + lz * cosY];
    // Pitched striped navy-cream command tent (4.4m wide x 4.8m long)
    B.box('timber', 4.5, 0.16, 4.9, x, 0.08, z, yaw, 0, 0, 0.45);
    B.box('canvasNavy', 4.1, 1.35, 4.4, x, 0.76, z, yaw, 0, 0, 0.32);
    B.gableRoof('canvasNavy', 'canvasNavy', 4.2, 2.05, 4.5, 0.32, x, 1.42, z, yaw, 0.32);
    // Ridgepole finials + front open entry shadow & hanging warm lantern
    B.box('timber', 0.18, 0.18, 5.4, x, 3.50, z, yaw, 0, 0, 0.45, null, false);
    const [ex, ez] = toWorld(0, 2.28);
    B.box('iron', 1.42, 1.95, 0.12, ex, 1.05, ez, yaw, 0, 0, 0.5, [0.5, 0.42, 0.35], false);
    const [lx, lz] = toWorld(1.12, 2.48);
    B.box('timber', 0.16, 2.1, 0.16, lx, 1.05, lz, yaw, 0, 0, 0.45);
    B.panel('windowGlow', 0.32, 0.42, 0.32, lx, 1.92, lz, yaw, 0, 0);
    if (game && game.addFlameGlowSprite && glowTex) {
      game.addFlameGlowSprite(lx, 1.92, lz, 1.45, glowTex, x * 0.1);
    }
    if (obstacles) obstacles.push({ x, z, r: 2.55 });
  }

  function addOutpostWatchtower(B, obstacles, x, z, yaw, game, glowTex, low) {
    const segs = low ? 6 : 8;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => [x + lx * cosY + lz * sinY, z - lx * sinY + lz * cosY];
    const deckY = 3.55;
    const roofY = 5.45;
    const half = 1.42;

    // 4 heavy corner timber legs + stone footings
    [[-half, -half], [half, -half], [-half, half], [half, half]].forEach(([px, pz]) => {
      const [wx, wz] = toWorld(px, pz);
      B.cyl('stoneDark', 0.36, 0.46, 0.48, 6, wx, 0.24, wz, 0, 0, 0, 0.45);
      B.cyl('timber', 0.21, 0.24, roofY, segs, wx, roofY * 0.5, wz, 0, 0, 0, 0.45);
    });
    // Cross-bracing timber beams between legs
    [[-half, 0, 0], [half, 0, 0], [0, -half, Math.PI * 0.5], [0, half, Math.PI * 0.5]].forEach(([bx, bz, br]) => {
      const [wx, wz] = toWorld(bx, bz);
      B.box('timber', 0.16, 0.16, half * 2.1, wx, 1.75, wz, yaw + br, 0.55, 0, 0.45, null, false);
      B.box('timber', 0.16, 0.16, half * 2.1, wx, 1.75, wz, yaw + br, -0.55, 0, 0.45, null, false);
    });
    // Elevated watch deck + wooden parapet railing
    B.box('timber', half * 2 + 0.72, 0.24, half * 2 + 0.72, x, deckY, z, yaw, 0, 0, 0.42, null, false);
    [[-half - 0.2, 0, 0], [half + 0.2, 0, 0], [0, -half - 0.2, Math.PI * 0.5], [0, half + 0.2, Math.PI * 0.5]].forEach(([rx, rz, rr]) => {
      const [wx, wz] = toWorld(rx, rz);
      B.box('timber', 0.18, 0.92, half * 2 + 0.45, wx, deckY + 0.54, wz, yaw + rr, 0, 0, 0.45, null, false);
    });
    // Pitched cedar-shingle roof over watch deck
    B.gableRoof('shingleWarm', 'timber', half * 2 + 0.55, 1.55, half * 2 + 0.55, 0.48, x, roofY, z, yaw, 0.44);
    // Wooden access ladder facing inward (+Z)
    const [lx1, lz1] = toWorld(-0.42, half + 0.36);
    const [lx2, lz2] = toWorld(0.42, half + 0.36);
    B.box('timber', 0.12, deckY + 0.3, 0.12, lx1, deckY * 0.5, lz1, yaw, -0.18, 0, 0.45);
    B.box('timber', 0.12, deckY + 0.3, 0.12, lx2, deckY * 0.5, lz2, yaw, -0.18, 0, 0.45);
    for (let r = 0; r < 6; r++) {
      const ry = 0.52 + r * 0.54;
      const [rx, rz] = toWorld(0, half + 0.65 - r * 0.09);
      B.box('timber', 0.88, 0.09, 0.11, rx, ry, rz, yaw, 0, 0, 0.45, null, false);
    }
    // Signal brazier glowing atop the watchtower deck
    B.cyl('iron', 0.56, 0.34, 0.52, segs, x, deckY + 0.42, z, 0, 0, 0, 0.5, null, false);
    B.cyl('emberGlow', 0.48, 0.42, 0.18, segs, x, deckY + 0.68, z, 0, 0, 0, 0.5, null, false);
    if (game && game.addFlameGlowSprite && glowTex) {
      game.addFlameGlowSprite(x, deckY + 1.05, z, 2.0, glowTex, x * 0.07);
    }
    if (obstacles) obstacles.push({ x, z, r: 2.0 });
  }

  // ---------------------------------------------------------------------------
  // 4. Prototype Mixins: Ashenvale Bastion & Frontier Palisade Outposts
  // ---------------------------------------------------------------------------
  Object.assign(GP, {
    buildAshenvaleBastion() {
      if (this._bastionBuilt || !this.scene) return;
      this._bastionBuilt = true;
      const low = isLowTier(this);
      const mats = buildSharedMaterials(this);
      const glowTex = this._warmFlameTex || (this._warmFlameTex = this.createGlowSpriteTex('rgba(255, 225, 130, 0.95)', 'rgba(255, 105, 25, 0.42)'));
      const cyanTex = this._cyanGlowTex || (this._cyanGlowTex = this.createGlowSpriteTex('#b8fff7', 'rgba(32,216,196,0.45)'));
      if (!this.worldObstacles) this.worldObstacles = [];
      if (!this.worldProps) this.worldProps = [];

      // Anchor batch group right at center of Bastion (0, 10) for optimal 110m culling
      const B = new GeoBatcher(mats, 0, 10);
      const obs = this.worldObstacles;

      // ---- A. Fortress Perimeter Walls & 4 Slate-Roofed Corner Watchtowers ----
      const XW = 23.5, ZN = -9.5, ZS = 30.5;
      addCornerWatchtower(B, obs, -XW, ZN, { low });
      addCornerWatchtower(B, obs, XW, ZN, { low });
      addCornerWatchtower(B, obs, -XW, ZS, { low });
      addCornerWatchtower(B, obs, XW, ZS, { low });

      // North Gatehouse (open 6.6m vaulted archway at x=0, z=-9.5) + Full-Height North Curtain Walls
      addBastionGatehouse(B, obs, 0, ZN, 6.6, Math.PI, { towerW: 3.4, towerH: 6.4, clearH: 4.2 });
      addStoneCurtainWall(B, obs, -XW + 2.4, ZN, -5.0, ZN, { height: 4.6, inwardSign: -1, low });
      addStoneCurtainWall(B, obs, 5.0, ZN, XW - 2.4, ZN, { height: 4.6, inwardSign: -1, low });

      // West & East Full-Height Curtain Walls (heroic 4.6m battlements + interior wall-walk)
      addStoneCurtainWall(B, obs, -XW, ZN + 2.4, -XW, ZS - 2.4, { height: 4.6, inwardSign: 1, low });
      addStoneCurtainWall(B, obs, XW, ZS - 2.4, XW, ZN + 2.4, { height: 4.6, inwardSign: 1, low });

      // Grand South Gatehouse (wide 7.6m South Boulevard exit into Meadows) + Camera-Friendly Stepped-Low South Parapet
      addBastionGatehouse(B, obs, 0, ZS, 7.6, 0, { towerW: 3.8, towerH: 7.0, clearH: 4.4 });
      addStoneCurtainWall(B, obs, -XW + 2.4, ZS, -5.7, ZS, { height: 2.55, thick: 1.55, inwardSign: 1, low });
      addStoneCurtainWall(B, obs, 5.7, ZS, XW - 2.4, ZS, { height: 2.55, thick: 1.55, inwardSign: 1, low });

      // Flanking fiery gate braziers welcoming travelers outside South & North Gates
      if (this.placeBrazierPost) {
        this.placeBrazierPost(-5.6, ZS + 3.2, 1.18, glowTex, 0.5);
        this.placeBrazierPost(5.6, ZS + 3.2, 1.18, glowTex, 2.1);
        this.placeBrazierPost(-4.6, ZN - 2.6, 1.05, glowTex, 1.2);
        this.placeBrazierPost(4.6, ZN - 2.6, 1.05, glowTex, 3.0);
      }

      // ---- B. Stepped Astral Portal Dais (0, 0) & Central Sanctuary Curbs ----
      const daisSegs = low ? 8 : 12;
      B.cyl('stoneDark', 4.35, 4.65, 0.20, daisSegs, 0, 0.10, 0, Math.PI / 8, 0, 0, 0.36);
      B.cyl('stone', 3.45, 3.65, 0.28, daisSegs, 0, 0.16, 0, Math.PI / 8, 0, 0, 0.36);
      B.cyl('gold', 3.55, 3.55, 0.04, daisSegs, 0, 0.31, 0, Math.PI / 8, 0, 0, 0.5, null, false);
      // 4 decorative stone rune bollards framing the north/flank sides of the Portal (open south entry!)
      [[-3.6, -2.1], [3.6, -2.1], [-3.9, 1.6], [3.9, 1.6]].forEach(([bx, bz]) => {
        B.box('stoneDark', 0.62, 1.18, 0.62, bx, 0.59, bz, 0, 0, 0, 0.45);
        B.box('crystalGlow', 0.28, 0.32, 0.28, bx, 1.32, bz, Math.PI * 0.25, 0, 0, 0.5, null, false);
      });

      // ---- C. West District: Blacksmith Forge Lodge & Guild Workshop (frames Kaelen at -7.5, 8) ----
      addMedievalLodge(B, obs, -17.0, 7.6, Math.PI * 0.5, { w: 6.2, d: 7.4, roofMat: 'slate', forge: true, chimney: true });
      if (this.addFlameGlowSprite) this.addFlameGlowSprite(-11.8, 1.75, 9.1, 1.85, glowTex, 0.9);
      addMedievalLodge(B, obs, -17.0, 21.8, Math.PI * 0.5, { w: 5.6, d: 6.8, hUpper: 2.0, roofH: 2.5, roofMat: 'slate', chimney: true });

      // ---- D. East District: Cleric Sanctuary Chapel, Crystal Fountain & Herb Beds (frames Seraphina at 7.5, 8) ----
      addMedievalLodge(B, obs, 17.0, 7.6, -Math.PI * 0.5, { w: 6.4, d: 8.0, hBase: 1.65, hUpper: 2.55, roofH: 3.1, roofMat: 'slate', spire: true, chimney: false });
      addMedievalLodge(B, obs, 17.0, 22.8, -Math.PI * 0.5, { w: 5.6, d: 6.6, hUpper: 2.0, roofH: 2.45, roofMat: 'slate', chimney: true });

      // Glowing Healing Crystal Fountain beside the Cleric Sanctuary
      const fx = 13.0, fz = 13.0;
      B.cyl('stoneDark', 1.68, 1.84, 0.46, 8, fx, 0.23, fz, Math.PI / 8, 0, 0, 0.4);
      B.cyl('crystalGlow', 1.38, 1.38, 0.14, 8, fx, 0.42, fz, Math.PI / 8, 0, 0, 0.5, [0.75, 0.95, 1.0], false);
      B.cone('crystalGlow', 0.44, 1.65, 6, fx, 1.25, fz, 0.2, 0.5);
      B.cone('crystalGlow', 0.26, 1.05, 5, fx + 0.42, 0.92, fz + 0.24, 0.8, 0.5);
      B.cone('crystalGlow', 0.24, 0.96, 5, fx - 0.38, 0.88, fz - 0.22, -0.5, 0.5);
      if (this.addFlameGlowSprite) this.addFlameGlowSprite(fx, 1.55, fz, 2.25, cyanTex, 1.4);
      obs.push({ x: fx, z: fz, r: 1.85 });

      // Two lush timber-framed Herb Planter Beds next to the Cleric Sanctuary
      [[13.4, 16.5], [13.4, 18.8]].forEach(([hx, hz]) => {
        B.box('timber', 2.45, 0.44, 1.28, hx, 0.22, hz, 0, 0, 0, 0.48);
        B.box('foliage', 2.18, 0.28, 1.02, hx, 0.48, hz, 0, 0, 0, 0.5, [0.95, 1.08, 0.88], false);
        if (!low) {
          for (let g = -2; g <= 2; g++) {
            B.cone('foliage', 0.24, 0.42, 5, hx + g * 0.42, 0.72, hz + (g % 2) * 0.18, g, 0.5, [0.85, 1.15, 0.8]);
          }
        }
        obs.push({ x: hx, z: hz, r: 1.15 });
      });

      // ---- E. Striped Merchant Market Stalls, Wooden Quest Noticeboard & Street Lanterns ----
      addMarketStall(B, obs, -11.2, 15.2, Math.PI * 0.42, 'canvasNavy');
      addMarketStall(B, obs, -10.4, 24.4, Math.PI * 0.68, 'canvasCrimson');
      addMarketStall(B, obs, 10.4, 24.4, -Math.PI * 0.68, 'canvasCrimson');

      // Wooden Quest Noticeboard beside Warden Elric (+7.1, 15.2)
      const nx = 7.3, nz = 15.4, nyaw = -0.35;
      B.box('timber', 0.18, 2.35, 0.18, nx - 0.92 * Math.cos(nyaw), 1.175, nz + 0.92 * Math.sin(nyaw), nyaw, 0, 0, 0.45);
      B.box('timber', 0.18, 2.35, 0.18, nx + 0.92 * Math.cos(nyaw), 1.175, nz - 0.92 * Math.sin(nyaw), nyaw, 0, 0, 0.45);
      B.panel('notice', 1.78, 1.28, 0.16, nx, 1.56, nz, nyaw, 0, 0);
      B.gableRoof('shingleWarm', 'timber', 0.85, 0.42, 2.25, 0.12, nx, 2.26, nz, nyaw + Math.PI * 0.5, 0.5);
      obs.push({ x: nx, z: nz, r: 1.05 });

      // Warm Iron Street Lantern Posts lining plaza walkways (arms reaching inward toward boulevard)
      addStreetLantern(B, this, -6.2, 21.0, glowTex, 0.3, 0);
      addStreetLantern(B, this, 6.2, 21.0, glowTex, 1.8, Math.PI);
      addStreetLantern(B, this, -6.4, 4.2, glowTex, 3.1, 0);
      addStreetLantern(B, this, 6.4, 4.2, glowTex, 4.4, Math.PI);

      const grp = B.buildGroup('ashenvale_bastion_arch');
      this.scene.add(grp);
      this.worldProps.push(grp);
      this._bastionGroup = grp;
    },

    buildFrontierOutpost(z, glowTex, blueTex) {
      if (!z || !this.scene || !this.worldGen) return false;
      const wg = this.worldGen;
      const low = isLowTier(this);
      const mats = buildSharedMaterials(this);
      const [cx, cz] = z.center;
      const wpX = cx + 8, wpZ = cz + 6;
      const hasQG = z.id !== 'meadows';
      const qgX = cx - 3, qgZ = cz + 2;
      const rng = makeRng((z.idx + 1) * 0x9E3779B1);
      if (!this.worldObstacles) this.worldObstacles = [];
      if (!this.worldProps) this.worldProps = [];

      const B = new GeoBatcher(mats, cx, cz);
      const obs = this.worldObstacles;
      const R = 20.0;
      const BAYS = 24;
      const dA = (Math.PI * 2) / BAYS;

      // 1) Identify road-crossing bays around the 20m perimeter (tight 2-bay ~10m gates keep roads wide open AND carry pitched timber gatehouses!)
      const bayRd = new Array(BAYS);
      const bayOpen = new Array(BAYS).fill(false);
      let minRd = 1e9, minBay = 0;
      for (let i = 0; i < BAYS; i++) {
        const a = (i + 0.5) * dA;
        const px = cx + Math.cos(a) * R, pz = cz + Math.sin(a) * R;
        const rd = wg.roadDist(px, pz);
        bayRd[i] = rd;
        if (rd < minRd) { minRd = rd; minBay = i; }
        if (rd < 5.8) bayOpen[i] = true;
      }
      if (!bayOpen.some(Boolean)) {
        bayOpen[minBay] = true;
        bayOpen[(minBay + 1) % BAYS] = true;
      }

      // Group contiguous open bays into clean gate spans (cap wide highway openings to best 2 bays ~10.2m centered on road)
      const gates = [];
      const visited = new Array(BAYS).fill(false);
      for (let i = 0; i < BAYS; i++) {
        if (!bayOpen[i] || visited[i]) continue;
        let s = i;
        while (bayOpen[(s - 1 + BAYS) % BAYS] && (s - 1 + BAYS) % BAYS !== i) s = (s - 1 + BAYS) % BAYS;
        const run = [];
        let cur = s;
        while (bayOpen[cur] && !visited[cur] && run.length < BAYS) {
          visited[cur] = true;
          run.push(cur);
          cur = (cur + 1) % BAYS;
        }
        if (run.length > 2) {
          // Pick the 2 contiguous bays closest to road centerline; close the outer bays so the pitched gatehouse fits cleanly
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

      // 2) Build Timber Gatehouses across each road opening (matching Mockup B!)
      gates.forEach((g) => {
        const a0 = g.start * dA;
        const a1 = (g.start + g.count) * dA;
        const x0 = cx + Math.cos(a0) * R, z0 = cz + Math.sin(a0) * R;
        const x1 = cx + Math.cos(a1) * R, z1 = cz + Math.sin(a1) * R;
        const span = Math.hypot(x1 - x0, z1 - z0);
        const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
        const gYaw = Math.atan2(mx - cx, mz - cz); // outward normal

        // Sturdy twin mossy-stone base piers + heavy timber gate posts + hanging lanterns & banners
        [[x0, z0, -1], [x1, z1, 1]].forEach(([px, pz, side]) => {
          B.cyl('stoneDark', 0.68, 0.88, 0.92, 7, px, 0.46, pz, 0, 0, 0, 0.42);
          B.cyl('timber', 0.34, 0.38, 4.45, 7, px, 2.22, pz, 0, 0, 0, 0.45);
          // Outward-facing hanging navy-gold faction pennant & warm iron lantern
          const outX = Math.sin(gYaw), outZ = Math.cos(gYaw);
          const bx = px + outX * 0.48, bz = pz + outZ * 0.48;
          B.panel('banner', 0.92, 2.05, 0.06, bx, 2.25, bz, gYaw, 0, 0);
          B.box('timber', 1.08, 0.12, 0.14, bx, 3.32, bz, gYaw, 0, 0, 0.5, null, false);
          const lx = px + outX * 0.72, lz = pz + outZ * 0.72;
          B.panel('windowGlow', 0.30, 0.40, 0.30, lx, 3.45, lz, gYaw, 0, 0);
          if (this.addFlameGlowSprite) this.addFlameGlowSprite(lx, 3.45, lz, 1.4, glowTex, side * 1.1 + g.start);
          obs.push({ x: px, z: pz, r: 0.85 });
        });

        // Pitched cedar-shingle timber gate lintel bridging openings cleanly (4.3m walkable clearance!)
        if (span <= 12.2) {
          const spanAng = Math.atan2(x1 - x0, z1 - z0);
          B.box('timber', 0.52, 0.48, span + 1.0, mx, 4.38, mz, spanAng, 0, 0, 0.45, null, false);
          B.gableRoof('shingleWarm', 'timber', 1.85, 1.05, span + 1.5, 0.28, mx, 4.58, mz, spanAng, 0.46);
          B.box('timber', 0.22, 0.20, span + 2.0, mx, 5.66, mz, spanAng, 0, 0, 0.48, null, false);
        }
      });

      // 3) Pick 2 ideal perimeter corners for Elevated Timber Watchtowers (closed bays away from gates)
      const closedBays = [];
      for (let i = 0; i < BAYS; i++) {
        if (!bayOpen[i] && !bayOpen[(i + 1) % BAYS] && !bayOpen[(i - 1 + BAYS) % BAYS]) closedBays.push(i);
      }
      const towerBays = [];
      if (closedBays.length >= 2) {
        // Space the 2 watchtowers roughly opposite / 135° apart for balanced silhouette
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

      // 4) Continuous Sharpened Timber Palisade + Mossy Embankment + Interior Walkway on all closed bays
      const logSegs = low ? 5 : 7;
      for (let i = 0; i < BAYS; i++) {
        if (bayOpen[i]) continue;
        const a0 = i * dA, a1 = (i + 1) * dA;
        const x0 = cx + Math.cos(a0) * R, z0 = cz + Math.sin(a0) * R;
        const x1 = cx + Math.cos(a1) * R, z1 = cz + Math.sin(a1) * R;
        const dx = x1 - x0, dz = z1 - z0;
        const segLen = Math.hypot(dx, dz);
        const segAng = Math.atan2(dx, dz);
        const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
        const midA = (a0 + a1) * 0.5;
        const inX = -Math.cos(midA), inZ = -Math.sin(midA);

        // Mossy stone/earthen base embankment along bottom of palisade
        B.box('stoneDark', 1.15, 0.56, segLen + 0.15, mx, 0.28, mz, segAng, 0, 0, 0.42, [0.86, 0.92, 0.82]);

        // Individual sharpened wooden logs with organic height & warm tonal variance
        const logsPerBay = low ? 8 : 11;
        for (let k = 0; k < logsPerBay; k++) {
          const f = (k + 0.5) / logsPerBay;
          const lx = x0 + dx * f, lz = z0 + dz * f;
          const lh = 2.68 + (rng() - 0.5) * 0.34;
          const v = 0.88 + rng() * 0.22;
          const lr = segLen / (logsPerBay * 1.92);
          B.cyl('timber', lr * 0.94, lr * 1.04, lh, logSegs, lx, lh * 0.5, lz, 0, 0, 0, 0.45, [v, v * 0.96, v * 0.92]);
          B.cone('timber', lr * 0.94, 0.44, logSegs, lx, lh + 0.22, lz, 0, 0.5, [v * 1.08, v * 1.02, v * 0.94]);
        }

        // Two horizontal lashed timber crossbeams + angled exterior support brace
        B.box('timber', 0.62, 0.20, segLen + 0.12, mx, 1.05, mz, segAng, 0, 0, 0.48, [0.85, 0.80, 0.75], false);
        B.box('timber', 0.62, 0.20, segLen + 0.12, mx, 2.25, mz, segAng, 0, 0, 0.48, [0.85, 0.80, 0.75], false);
        // Angled outer timber brace post
        const brX = mx - inX * 0.88, brZ = mz - inZ * 0.88;
        B.box('timber', 0.18, 2.25, 0.18, brX, 0.95, brZ, Math.atan2(-inX, -inZ), 0.52, 0, 0.48);

        // Interior elevated timber rampart walkway running cleanly inside the palisade!
        const wkX = mx + inX * 1.08, wkZ = mz + inZ * 1.08;
        B.box('timber', 1.25, 0.18, segLen + 0.2, wkX, 1.52, wkZ, segAng, 0, 0, 0.45, [0.96, 0.92, 0.86], false);
        B.box('timber', 0.22, 1.48, 0.22, wkX + inX * 0.38, 0.74, wkZ + inZ * 0.38, segAng, 0, 0, 0.48);

        // Smooth wall collision circles (2 per bay)
        obs.push({ x: x0 + dx * 0.28, z: z0 + dz * 0.28, r: 1.35 });
        obs.push({ x: x0 + dx * 0.72, z: z0 + dz * 0.72, r: 1.35 });
      }

      // Place the 2 Elevated Watchtowers perched right onto the chosen palisade corners
      towerBays.forEach((bi) => {
        const a = (bi + 0.5) * dA;
        const tx = cx + Math.cos(a) * (R - 1.45), tz = cz + Math.sin(a) * (R - 1.45);
        const tyaw = Math.atan2(cx - tx, cz - tz);
        addOutpostWatchtower(B, obs, tx, tz, tyaw, this, glowTex, low);
      });

      // 5) Stepped Octagonal Stone Dais framing the Waypoint Shrine (wpX, wpZ)
      B.cyl('stoneDark', 3.35, 3.65, 0.22, 8, wpX, 0.11, wpZ, Math.PI / 8, 0, 0, 0.38);
      B.cyl('stone', 2.65, 2.85, 0.34, 8, wpX, 0.21, wpZ, Math.PI / 8, 0, 0, 0.38);
      B.cyl('stoneDark', 1.95, 2.10, 0.44, 8, wpX, 0.26, wpZ, Math.PI / 8, 0, 0, 0.38);

      // 6) Interior Camp Layout Helper (respects roads, waypoint, quest giver, & towers)
      const placed = [];
      const fitsInside = (x, zPos, r, minRoad = 6.5) => {
        if (Math.hypot(x - cx, zPos - cz) > R - r - 2.4) return false;
        if (wg.roadDist(x, zPos) < minRoad) return false;
        if (Math.hypot(x - wpX, zPos - wpZ) < r + 4.4) return false;
        if (hasQG && Math.hypot(x - qgX, zPos - qgZ) < r + 3.2) return false;
        for (let i = 0; i < placed.length; i++) {
          if (Math.hypot(x - placed[i].x, zPos - placed[i].z) < placed[i].r + r + 1.4) return false;
        }
        return true;
      };
      const pickCampSlot = (rMin, rMax, obsR, minRoad, preferA) => {
        for (let pass = 0; pass < 2; pass++) {
          const rdReq = pass === 0 ? minRoad : Math.max(4.8, minRoad - 1.8);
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

      // A) Half-Timber Frontier Garrison Lodge (warm cedar roof + stone chimney + glowing windows!)
      const lodgeSlot = pickCampSlot(10.8, 12.8, 3.8, 7.2, -Math.PI * 0.5);
      if (lodgeSlot) {
        const lyaw = Math.atan2(cx - lodgeSlot.x, cz - lodgeSlot.z);
        addMedievalLodge(B, obs, lodgeSlot.x, lodgeSlot.z, lyaw, {
          w: 5.4, d: 6.4, hBase: 1.2, hUpper: 2.0, roofH: 2.55, roofMat: 'shingleWarm', chimney: true
        });
        placed.push({ x: lodgeSlot.x, z: lodgeSlot.z, r: 4.0 });
      }

      // B) Striped Navy-Cream Ranger Command Tent right alongside the Lodge
      const tentSlot = pickCampSlot(10.2, 12.6, 2.8, 6.4, lodgeSlot ? lodgeSlot.a + 0.62 : 0.4);
      if (tentSlot) {
        const tyaw = Math.atan2(cx - tentSlot.x, cz - tentSlot.z);
        addRangerTent(B, obs, tentSlot.x, tentSlot.z, tyaw, this, glowTex);
        placed.push({ x: tentSlot.x, z: tentSlot.z, r: 3.1 });
      }

      // C) Crackling Stone-Ring Campfire + 4 Wooden Benches (always finds a clear inner courtyard spot off the road!)
      const fireSlot = pickCampSlot(3.5, 11.8, 2.2, 4.4, lodgeSlot ? lodgeSlot.a - 0.85 : Math.PI * 0.75)
        || pickCampSlot(4.0, 13.5, 1.9, 3.2, -Math.PI * 0.25);
      if (fireSlot) {
        addCampfireAndBenches(B, this, obs, fireSlot.x, fireSlot.z, glowTex, z.idx * 1.4);
        placed.push({ x: fireSlot.x, z: fireSlot.z, r: 3.0 });
      }

      // D) Compact Field Forge Hearth + Glowing Coals & Anvil Block tucked cleanly inside palisade
      const forgeSlot = pickCampSlot(10.8, 13.8, 2.1, 5.2, tentSlot ? tentSlot.a + 0.55 : -1.2);
      if (forgeSlot) {
        const fyaw = Math.atan2(cx - forgeSlot.x, cz - forgeSlot.z);
        const fCos = Math.cos(fyaw), fSin = Math.sin(fyaw);
        B.box('stone', 1.95, 1.10, 1.65, forgeSlot.x, 0.55, forgeSlot.z, fyaw, 0, 0, 0.4);
        B.box('stoneDark', 1.35, 1.48, 1.05, forgeSlot.x - fSin * 0.32, 1.78, forgeSlot.z - fCos * 0.32, fyaw, 0, 0, 0.4, null, false);
        B.box('emberGlow', 1.15, 0.34, 0.88, forgeSlot.x + fSin * 0.16, 1.20, forgeSlot.z + fCos * 0.16, fyaw, 0, 0, 0.5, null, false);
        B.box('iron', 0.82, 0.48, 0.46, forgeSlot.x + fCos * 1.55, 0.48, forgeSlot.z - fSin * 1.55, fyaw + 0.3, 0, 0, 0.5);
        B.cyl('timber', 0.36, 0.40, 0.48, 6, forgeSlot.x + fCos * 1.55, 0.24, forgeSlot.z - fSin * 1.55, 0, 0, 0, 0.48);
        if (this.addFlameGlowSprite) this.addFlameGlowSprite(forgeSlot.x + fSin * 0.16, 1.58, forgeSlot.z + fCos * 0.16, 1.65, glowTex, 2.2);
        obs.push({ x: forgeSlot.x, z: forgeSlot.z, r: 1.55 });
        placed.push({ x: forgeSlot.x, z: forgeSlot.z, r: 2.3 });
      }

      // Supply wagon + crate/barrel cluster on opposite interior arc
      const wagSlot = pickCampSlot(11.2, 13.8, 2.0, 6.2, lodgeSlot ? lodgeSlot.a - 0.65 : 2.2);
      if (wagSlot && this.placeMMOProp) {
        const wyaw = Math.atan2(cx - wagSlot.x, cz - wagSlot.z) + Math.PI * 0.45;
        this.placeMMOProp('prop_wagon.glb', wagSlot.x, wagSlot.z, 1.08, wyaw, 1.55);
        this.placeMMOProp('prop_barrel.glb', wagSlot.x + 1.8, wagSlot.z + 1.1, 1.18, 0.3, 0.55);
        this.placeMMOProp('prop_crate.glb', wagSlot.x - 1.7, wagSlot.z + 1.2, 1.15, -0.4, 0.6);
        placed.push({ x: wagSlot.x, z: wagSlot.z, r: 2.5 });
      }

      const grp = B.buildGroup('frontier_outpost_' + z.id);
      const px = this.player ? this.player.pos.x : 0;
      const pz = this.player ? this.player.pos.z : 0;
      grp.visible = ((cx - px) * (cx - px) + (cz - pz) * (cz - pz)) <= 12100;
      this.scene.add(grp);
      this.worldProps.push(grp);
      return true;
    }
  });
})();
