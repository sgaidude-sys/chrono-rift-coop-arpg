/* =============================================================================
 * Chrono-Rift — auto-hunt / auto-run find their way around walls and objects
 *
 *  Auto-hunt and the objective auto-run used to steer in a straight line at their target, so a
 *  monster or quest on the other side of the Bastion wall (or behind a house, a tree, a ridge) kept
 *  the hero running into it forever.
 *
 *  Here: while the straight line ahead is clear (checked 4x a second over the next 14 m against the
 *  same collision circles and ridges the hero collides with), nothing changes. When it is blocked, a
 *  small grid path (1.25 m cells, at most ~150 m across, built only then) is found around the
 *  obstacles and the hero follows it, e.g. out through the town gate. If the hero still makes no
 *  progress, or there is no way through, the caller is told (null) so it can pick another target.
 *
 *  API (prototype): crPathNext(x, z, dt, useRoads) -> point to steer at, or null = unreachable.
 *                   crPathReset() forgets the current route.
 *  Off switch: ?autopath=0 (or localStorage cr_autopath_off = 1). window.CR_AUTOPATH.stats.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined') return;
  const GP = ChronoRiftCoOpGame.prototype;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('autopath') === '0';
  try { if (localStorage.getItem('cr_autopath_off') === '1') off = true; } catch (e) { /* storage blocked */ }
  const stats = { plans: 0, fails: 0, stuck: 0, lastMs: 0, lastCells: 0, lastLen: 0, mode: 'direct' };
  window.CR_AUTOPATH = { off, stats };

  const CELL = 1.25;          // grid cell (m)
  const PAD = 1.0;            // hero radius 0.55 + a little clearance
  const LOOK = 14;            // straight-line check distance (m)
  const MAXSPAN = 150;        // largest grid side (m)
  const CHUNK = (window.MMO && window.MMO.WORLD && window.MMO.WORLD.chunk) || 64;

  // A ridge opening can be hundreds of metres outside the local grid. The main road
  // connects zones in level order, before any branches (world_core.layoutStages).
  // Cache only the short stretch through each pass, including its approaches.
  const worldPasses = new WeakMap();
  function passRoute(g, sx, sz, tx, tz) {
    const wg = g.worldGen;
    if (!wg?.segments?.length || !wg.zoneAt) return null;
    const from = wg.zoneAt(sx, sz).i, to = wg.zoneAt(tx, tz).i;
    if (from === to) return null;
    let passes = worldPasses.get(wg);
    if (!passes) {
      passes = [];
      const road = wg.segments;
      for (let i = 1; i + 1 < road.length && passes.length < wg.zones.length - 1; i++) {
        const s = road[i];
        if (wg.zoneAt(s.bx, s.bz).i !== passes.length + 1) continue;
        const before = road[i - 1], after = road[i + 1];
        passes.push([{ x: before.ax, z: before.az }, { x: s.ax, z: s.az },
                     { x: s.bx, z: s.bz }, { x: after.bx, z: after.bz }]);
      }
      worldPasses.set(wg, passes);
    }
    const route = [];
    for (let i = Math.min(from, to); i < Math.max(from, to); i++) {
      if (!passes[i]) return null;
      route.push(...passes[i]);
    }
    if (from > to) route.reverse();
    // Start or finish partway through a pass without doubling back. Only test
    // nearby terrain here; the local grid still handles all prop collisions.
    const clear = (x, z, pt) => Math.hypot(x - pt.x, z - pt.z) <= MAXSPAN && segClear(g, x, z, pt.x, pt.z, []);
    if (clear(sx, sz, { x: tx, z: tz })) return null;
    while (route.length > 1 && clear(sx, sz, route[1])) route.shift();
    while (route.length > 1 && clear(tx, tz, route[route.length - 2])) route.pop();
    return route;
  }

  // every collision circle touching the box (town / outpost buildings + streamed props)
  function obstaclesIn(g, x0, z0, x1, z1) {
    const out = [];
    const wo = g.worldObstacles;
    if (wo) for (let i = 0; i < wo.length; i++) {
      const o = wo[i], r = o.r + PAD;
      if (o.x + r < x0 || o.x - r > x1 || o.z + r < z0 || o.z - r > z1) continue;
      out.push(o);
    }
    const wg = g.worldGen;
    if (wg && wg.chunk) {
      const ca = Math.floor((x0 - 4) / CHUNK), cb = Math.floor((x1 + 4) / CHUNK);
      const da = Math.floor((z0 - 4) / CHUNK), db = Math.floor((z1 + 4) / CHUNK);
      if ((cb - ca + 1) * (db - da + 1) <= 25) {
        for (let cx = ca; cx <= cb; cx++) for (let cz = da; cz <= db; cz++) {
          const obs = wg.chunk(cx, cz).obstacles;
          for (let i = 0; i < obs.length; i++) {
            const o = obs[i]; if (o._sliced) continue;
            const r = o.r + PAD;
            if (o.x + r < x0 || o.x - r > x1 || o.z + r < z0 || o.z - r > z1) continue;
            out.push(o);
          }
        }
      }
    }
    return out;
  }

  function ridge(g, x, z) { try { return !!(g.worldGen && g.worldGen.blockedAt && g.worldGen.blockedAt(x, z)); } catch (e) { return false; } }

  function pointFree(g, obs, x, z) {
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i], r = o.r + PAD, dx = x - o.x, dz = z - o.z;
      if (dx * dx + dz * dz < r * r) return false;
    }
    return !ridge(g, x, z);
  }

  // is the straight line a -> b walkable?
  function segClear(g, ax, az, bx, bz, obs) {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.01) return true;
    if (!obs) obs = obstaclesIn(g, Math.min(ax, bx) - 2, Math.min(az, bz) - 2, Math.max(ax, bx) + 2, Math.max(az, bz) + 2);
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i], r = o.r + PAD * 0.85;
      // closest point of the segment to the circle centre
      const t = Math.max(0, Math.min(len, (o.x - ax) * ux + (o.z - az) * uz));
      const px = ax + ux * t - o.x, pz = az + uz * t - o.z;
      if (px * px + pz * pz < r * r) {
        // standing inside a circle already (pushed against it): only block if the line goes deeper
        const sx = ax - o.x, sz = az - o.z;
        if (sx * sx + sz * sz < r * r && (sx * ux + sz * uz) >= 0) continue;
        return false;
      }
    }
    for (let s = 1.5; s < len; s += 1.5) if (ridge(g, ax + ux * s, az + uz * s)) return false;
    return !ridge(g, bx, bz) || ridge(g, ax, az);
  }

  // grid A* from the hero to (tx, tz); returns world points (excluding the start) or null
  function plan(g, sx, sz, tx, tz) {
    const t0 = performance.now();
    // a far target: plan to a point on the way, within the grid
    let gx = tx, gz = tz;
    const far = Math.hypot(tx - sx, tz - sz);
    const reach = MAXSPAN * 0.5 - 12;
    if (far > reach * 2) { gx = sx + (tx - sx) / far * reach * 1.6; gz = sz + (tz - sz) / far * reach * 1.6; }
    const cxm = (sx + gx) * 0.5, czm = (sz + gz) * 0.5;
    const half = Math.min(MAXSPAN * 0.5, Math.max(Math.abs(gx - sx), Math.abs(gz - sz)) * 0.5 + 24);
    const x0 = cxm - half, z0 = czm - half;
    const N = Math.ceil(half * 2 / CELL), NN = N * N;
    const obs = obstaclesIn(g, x0, z0, x0 + N * CELL, z0 + N * CELL);
    const blk = new Uint8Array(NN);
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i], r = o.r + PAD, r2 = r * r;
      const ia = Math.max(0, Math.floor((o.x - r - x0) / CELL)), ib = Math.min(N - 1, Math.floor((o.x + r - x0) / CELL));
      const ja = Math.max(0, Math.floor((o.z - r - z0) / CELL)), jb = Math.min(N - 1, Math.floor((o.z + r - z0) / CELL));
      for (let j = ja; j <= jb; j++) {
        const cz = z0 + (j + 0.5) * CELL - o.z;
        for (let i2 = ia; i2 <= ib; i2++) {
          const cx = x0 + (i2 + 0.5) * CELL - o.x;
          if (cx * cx + cz * cz < r2) blk[j * N + i2] = 1;
        }
      }
    }
    // ridges / world edge (cheap near the centre: blockedAt returns at once inside 300 m)
    const needRidge = Math.hypot(Math.abs(cxm) + half, Math.abs(czm) + half) > 290 || Math.abs(cxm) + half > 1500 || Math.abs(czm) + half > 1500;
    if (needRidge) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!blk[j * N + i] && ridge(g, x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL)) blk[j * N + i] = 1;
    }
    const cellOf = (x, z) => {
      const i = Math.max(0, Math.min(N - 1, Math.floor((x - x0) / CELL)));
      const j = Math.max(0, Math.min(N - 1, Math.floor((z - z0) / CELL)));
      return j * N + i;
    };
    // A free cell between tightly spaced props can be surrounded on all
    // four sides. Diagonal corner cutting is forbidden, so it has no exit.
    const usable = c => !blk[c] && (blk[c - N] === 0 || blk[c + N] === 0 ||
      (c % N > 0 && !blk[c - 1]) || (c % N < N - 1 && !blk[c + 1]));
    const nearestFree = (c, start = false) => {
      if (usable(c)) return c;
      const ci = c % N, cj = (c / N) | 0;
      for (let r = 1; r < 8; r++) {
        let best = -1, bd = 1e9;
        for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
          if (i < 0 || j < 0 || i >= N || j >= N || !usable(j * N + i)) continue;
          const d = (i - ci) * (i - ci) + (j - cj) * (j - cj);
          if (d >= bd) continue;
          if (start && !segClear(g, sx, sz, x0 + (i + .5) * CELL, z0 + (j + .5) * CELL, obs)) continue;
          bd = d; best = j * N + i;
        }
        if (best >= 0) return best;
      }
      return -1;
    };
    const origin = cellOf(sx, sz);
    const s = nearestFree(origin, true), e = nearestFree(cellOf(gx, gz));
    if (s < 0 || e < 0) { stats.fails++; return null; }
    const ei = e % N, ej = (e / N) | 0;
    const gs = new Float32Array(NN).fill(1e9), came = new Int32Array(NN).fill(-1), closed = new Uint8Array(NN);
    // binary heap of [f, cell]
    const hf = [], hc = [];
    const push = (f, c) => {
      let k = hf.length; hf.push(f); hc.push(c);
      while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= f) break; hf[k] = hf[p]; hc[k] = hc[p]; k = p; }
      hf[k] = f; hc[k] = c;
    };
    const pop = () => {
      const c = hc[0], lf = hf.pop(), lc = hc.pop();
      if (hf.length) {
        let k = 0; const n = hf.length;
        for (;;) {
          let m = 2 * k + 1; if (m >= n) break;
          if (m + 1 < n && hf[m + 1] < hf[m]) m++;
          if (hf[m] >= lf) break;
          hf[k] = hf[m]; hc[k] = hc[m]; k = m;
        }
        hf[k] = lf; hc[k] = lc;
      }
      return c;
    };
    const H = (c) => { const di = Math.abs((c % N) - ei), dj = Math.abs(((c / N) | 0) - ej); return (Math.max(di, dj) + 0.414 * Math.min(di, dj)); };
    gs[s] = 0; push(H(s), s);
    let found = false, expanded = 0;
    while (hf.length) {
      const c = pop();
      if (closed[c]) continue;
      closed[c] = 1; expanded++;
      if (c === e) { found = true; break; }
      if (expanded > 22000) break;
      const ci = c % N, cj = (c / N) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        if (blk[n] || closed[n]) continue;
        if (di && dj && (blk[cj * N + ni] || blk[nj * N + ci])) continue;   // no corner cutting
        const ng = gs[c] + (di && dj ? 1.414 : 1);
        if (ng < gs[n]) { gs[n] = ng; came[n] = c; push(ng + H(n), n); }
      }
    }
    stats.lastMs = +(performance.now() - t0).toFixed(2); stats.lastCells = expanded;
    if (!found) { stats.fails++; return null; }
    const cells = [];
    for (let c = e; c >= 0 && c !== s; c = came[c]) cells.push(c);
    cells.reverse();
    const W = (c) => ({ x: x0 + ((c % N) + 0.5) * CELL, z: z0 + (((c / N) | 0) + 0.5) * CELL });
    // keep only the corners the hero really needs (string pulling on the same grid)
    const losCells = (a, b) => {
      const ax = a % N, az = (a / N) | 0, bx = b % N, bz = (b / N) | 0;
      const steps = Math.max(Math.abs(bx - ax), Math.abs(bz - az)) * 2;
      for (let k = 1; k < steps; k++) {
        const f = k / steps, fx = ax + (bx - ax) * f, fz = az + (bz - az) * f;
        // check the cells the hero's body would brush as well
        const i1 = Math.floor(fx + 0.5), j1 = Math.floor(fz + 0.5), i0 = Math.round(fx), j0 = Math.round(fz);
        if (blk[j0 * N + i0] || blk[j1 * N + Math.min(N - 1, i1)] || blk[Math.min(N - 1, j1) * N + i0]) return false;
      }
      return true;
    };
    const pts = [];
    if (s !== origin) pts.push(W(s));
    let from = s, k = 0;
    while (k < cells.length) {
      let far2 = k;
      for (let m = cells.length - 1; m > k; m--) if (losCells(from, cells[m])) { far2 = m; break; }
      pts.push(W(cells[far2])); from = cells[far2]; k = far2 + 1;
    }
    if (pts.length) { const last = pts[pts.length - 1]; if (gx === tx && gz === tz && pointFree(g, obs, tx, tz)) { last.x = tx; last.z = tz; } }
    stats.plans++; stats.lastLen = pts.length;
    return pts;
  }

  Object.assign(GP, {
    crPathReset() { this._crPath = null; },

    // the point to steer at on the way to (tx, tz); null when there is no way there
    crPathNext(tx, tz, dt, useRoads = false) {
      const p = this.player;
      if (off || !p) return { x: tx, z: tz };
      const now = performance.now();
      let P = this._crPath;
      if (!P || P.useRoads !== useRoads || Math.hypot(P.tx - tx, P.tz - tz) > 3.5 || now - P.seen > 1500) {
        P = this._crPath = { tx, tz, pts: null, i: 0, checkT: 0, replanT: 0, seen: now, mvT: 0, lx: p.pos.x, lz: p.pos.z, stuck: 0 };
        P.useRoads = useRoads;
        P.route = useRoads && passRoute(this, p.pos.x, p.pos.z, tx, tz);
      }
      P.tx = tx; P.tz = tz; P.seen = now;
      const step = Math.min(0.1, dt || 0.016);
      const px = p.pos.x, pz = p.pos.z;
      // Keep the real objective for refresh and arrival. Local A* steers one leg at a time.
      if (P.route?.length) {
        const leg = P.route[0];
        if (Math.hypot(leg.x - px, leg.z - pz) < 3) {
          P.route.shift();
          P.pts = null; P.checkT = 0; P.replanT = 0;
        }
        if (P.route.length) { tx = P.route[0].x; tz = P.route[0].z; }
      }
      // progress check: about 1 s of steering with almost no movement
      P.mvT += step;
      if (P.mvT >= 1.0) {
        const moved = Math.hypot(px - P.lx, pz - P.lz);
        P.lx = px; P.lz = pz; P.mvT = 0;
        if (moved < 0.5) {
          P.stuck++; stats.stuck++;
          if (P.stuck >= 3) return null;                         // tried the way round too: give up on it
          P.pts = null; P.checkT = 0; P.forcePlan = true;
        } else if (moved > 1.5) P.stuck = 0;
      }
      const d = Math.hypot(tx - px, tz - pz);
      P.checkT -= step;
      if (P.checkT <= 0) {
        P.checkT = 0.25;
        const lk = Math.min(d, LOOK);
        const ex = px + (tx - px) / (d || 1) * lk, ez = pz + (tz - pz) / (d || 1) * lk;
        const clear = !P.forcePlan && segClear(this, px, pz, ex, ez);
        if (clear && (!P.pts || d <= LOOK)) { P.pts = null; stats.mode = 'direct'; }
        else if (!clear && (!P.pts || P.forcePlan || (P.replanT -= 0.25) <= 0)) {
          P.forcePlan = false; P.replanT = 4;
          P.pts = plan(this, px, pz, tx, tz); P.i = 0;
          if (!P.pts) return null;
          stats.mode = 'path';
        }
      }
      if (!P.pts || !P.pts.length) return { x: tx, z: tz };
      // move along: next corner once close, or skip ahead when the corner after is already in view
      while (P.i < P.pts.length - 1 && Math.hypot(P.pts[P.i].x - px, P.pts[P.i].z - pz) < 1.6) P.i++;
      const w = P.pts[P.i];
      if (P.i === P.pts.length - 1 && Math.hypot(w.x - px, w.z - pz) < 1.6) { P.pts = null; P.checkT = 0; return { x: tx, z: tz }; }
      return { x: w.x, z: w.z };
    }
  });
})();
