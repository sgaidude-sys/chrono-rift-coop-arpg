// =============================================================================
// CHRONO-RIFT WORLD CORE — pure math, no DOM / Three.js.
// Seeded world layout (zones, roads, camps, props) + terrain heights.
// Usable from the browser (<script>, exposes window.ChronoWorld) and from Node:
//   const { getTerrainHeight } = require('./world_core.js');
//   getTerrainHeight(120.5, -340.2)  // identical on every client and server
// Deterministic: everything derives from MMO.WORLD.seed; Math.random is never used.
// =============================================================================
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mmo_data.js'));
  else root.ChronoWorld = factory(root.MMO);
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  const W = M.WORLD;

  // ---------------------------------------------------------------------------
  // Deterministic RNG + noise
  // ---------------------------------------------------------------------------
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash2(x, z, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s | 0, 982451653)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, z, s) {
    const xi = Math.floor(x), zi = Math.floor(z);
    const xf = x - xi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    const a = hash2(xi, zi, s), b = hash2(xi + 1, zi, s), c = hash2(xi, zi + 1, s), d = hash2(xi + 1, zi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, z, s, oct) {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { sum += amp * vnoise(x * f, z * f, s + i * 17); norm += amp; f *= 2; amp *= 0.5; }
    return sum / norm;
  }
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);

  // ---------------------------------------------------------------------------
  // WORLD GENERATOR (pure data, identical on every client from the seed)
  // ---------------------------------------------------------------------------
  class WorldGen {
    constructor(deferLayout = false) {
      this.seed = W.seed;
      this.zones = M.ZONES.map((z, i) => Object.assign({}, z, { idx: i }));
      this.zoneById = {};
      this.zones.forEach(z => { this.zoneById[z.id] = z; });
      this.segments = [];
      this.segGrid = new Map();
      this.chunkCache = new Map();
      this._zr = { i: 0, j: 0, f: 0 };
      if (!deferLayout) this.buildLayout();
    }

    static async prepare(paint) {
      const world = new WorldGen(true);
      let start = performance.now();
      for (const _ of world.layoutStages()) {
        if (performance.now() - start < 6) continue;
        await paint();
        start = performance.now();
      }
      return world;
    }

    // Weighted, domain-warped Voronoi. f ≈ distance (world units) to the zone border.
    zoneAt(x, z, out = this._zr) {
      const S = W.scale || 1, fq = 0.0032 / S;
      const wx = x + (fbm(x * fq, z * fq, 11, 3) - 0.5) * 190 * S;
      const wz = z + (fbm(x * fq + 50, z * fq - 30, 23, 3) - 0.5) * 190 * S;
      let b1 = 1e9, b2 = 1e9, i1 = 0, i2 = 0;
      for (let i = 0; i < this.zones.length; i++) {
        const zn = this.zones[i];
        const d = Math.hypot(wx - zn.center[0], wz - zn.center[1]) / zn.weight;
        if (d < b1) { b2 = b1; i2 = i1; b1 = d; i1 = i; } else if (d < b2) { b2 = d; i2 = i; }
      }
      out.i = i1; out.j = i2; out.f = (b2 - b1) * 0.5;
      const tr = Math.hypot(x, z);
      if (tr < 260) { out.i = 0; out.f = Math.max(out.f, 260 - tr); }
      const edge = W.half - Math.max(Math.abs(x), Math.abs(z));
      if (edge < out.f) out.f = edge;
      return out;
    }

    zoneIdAt(x, z) { return this.zones[this.zoneAt(x, z).i].id; }

    addRoad(points) {
      for (let k = 0; k < points.length - 1; k++) {
        const s = { ax: points[k][0], az: points[k][1], bx: points[k + 1][0], bz: points[k + 1][1] };
        const id = this.segments.length;
        this.segments.push(s);
        const minX = Math.min(s.ax, s.bx) - 30, maxX = Math.max(s.ax, s.bx) + 30;
        const minZ = Math.min(s.az, s.bz) - 30, maxZ = Math.max(s.az, s.bz) + 30;
        for (let cx = Math.floor(minX / 100); cx <= Math.floor(maxX / 100); cx++) {
          for (let cz = Math.floor(minZ / 100); cz <= Math.floor(maxZ / 100); cz++) {
            const key = cx + ',' + cz;
            if (!this.segGrid.has(key)) this.segGrid.set(key, []);
            this.segGrid.get(key).push(id);
          }
        }
      }
    }

    curvedPath(ax, az, bx, bz, seed, wobble = 70) {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(2, Math.ceil(len / 45));
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      const pts = [];
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const off = (fbm(t * 3.1, seed * 0.37, seed, 2) - 0.5) * 2 * wobble * Math.sin(Math.PI * t);
        pts.push([ax + (bx - ax) * t + nx * off, az + (bz - az) * t + nz * off]);
      }
      return pts;
    }

    roadDist(x, z) {
      const ids = this.segGrid.get(Math.floor(x / 100) + ',' + Math.floor(z / 100));
      if (!ids) return 999;
      let best = 999;
      for (let k = 0; k < ids.length; k++) {
        const s = this.segments[ids[k]];
        const vx = s.bx - s.ax, vz = s.bz - s.az;
        const l2 = vx * vx + vz * vz || 1;
        let t = ((x - s.ax) * vx + (z - s.az) * vz) / l2;
        t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(x - (s.ax + vx * t), z - (s.az + vz * t));
        if (d < best) best = d;
      }
      return best;
    }

    insideZone(x, z, zoneIdx, margin) {
      const r = this.zoneAt(x, z);
      return r.i === zoneIdx && r.f > margin;
    }

    pickSite(zone, rng, rMin, rMax, margin, avoid, minAvoid, preferFarFromRoad, minTown = 380) {
      let best = null, bestScore = -1e9;
      for (let k = 0; k < 90; k++) {
        const a = rng() * Math.PI * 2;
        const r = rMin + rng() * (rMax - rMin);
        const x = zone.center[0] + Math.cos(a) * r, z = zone.center[1] + Math.sin(a) * r;
        if (Math.abs(x) > W.half - 120 || Math.abs(z) > W.half - 120) continue;
        if (!this.insideZone(x, z, zone.idx, margin)) continue;
        let minA = 1e9;
        for (const p of avoid) minA = Math.min(minA, Math.hypot(x - p[0], z - p[1]));
        if (minA < minAvoid) continue;
        if (Math.hypot(x, z) < minTown) continue;
        const rd = this.roadDist(x, z);
        const score = (preferFarFromRoad ? Math.min(rd, 300) : 0) + Math.min(minA, 600) * 0.5 + rng() * 40;
        if (score > bestScore) { bestScore = score; best = [x, z]; }
      }
      return best;
    }

    buildLayout() {
      // Ground workers and synchronous callers consume the same seeded layout.
      for (const _ of this.layoutStages()) { /* no frame boundary */ }
    }
    *layoutStages() {
      const rng = mulberry32(this.seed);
      // 1) Main road: town → each zone's outpost in level order
      const nodes = [[0, 0]].concat(this.zones.map(z => z.center));
      for (let k = 0; k < nodes.length - 1; k++) {
        this.addRoad(this.curvedPath(nodes[k][0], nodes[k][1], nodes[k + 1][0], nodes[k + 1][1], 101 + k, 90));
      }
      this.zones.forEach((z) => {
        z.outpost = z.id === 'meadows' ? [0, 0] : [z.center[0], z.center[1]];
        z.waypoint = z.id === 'meadows' ? [6, 4] : [z.center[0] + 8, z.center[1] + 6];
      });
      // 2) Boss arenas / world boss lairs / explore sites (far from the road)
      this.zones.forEach((z) => {
        const zr = mulberry32(this.seed * 7 + z.idx * 131);
        const avoid = [z.outpost, [0, 0]];
        const S = W.scale || 1;
        z.bossPos = this.pickSite(z, zr, 230 * S, 470 * S, 95, avoid, 230 * S, true, (z.id === 'meadows' ? 450 : 650) * S) || [z.center[0] + 200 * S, z.center[1]];
        avoid.push(z.bossPos);
        // Whisperwood's world boss is added by mmo_giants.js, which the ground worker never loads: without this the
        // baked ground, roads and minimap belonged to a different layout from the one the game walks on
        if (z.worldBoss || z.id === 'whisperwood') {
          z.worldBossPos = this.pickSite(z, zr, 180 * S, 520 * S, 95, avoid, 320 * S, true, 800 * S) || [z.center[0] - 220 * S, z.center[1]];
          avoid.push(z.worldBossPos);
        }
        z.sites = [];
        for (let s = 0; s < 2; s++) {
          const site = this.pickSite(z, zr, 140 * S, 420 * S, 60, avoid, 170 * S, false);
          if (site) { z.sites.push(site); avoid.push(site); }
        }
      });
      // 3) Branch roads to the arenas
      this.zones.forEach((z, k) => {
        this.addRoad(this.curvedPath(z.center[0], z.center[1], z.bossPos[0], z.bossPos[1], 300 + k, 45));
        if (z.worldBossPos) this.addRoad(this.curvedPath(z.center[0], z.center[1], z.worldBossPos[0], z.worldBossPos[1], 400 + k, 45));
      });
      yield;
      // 4) Monster camps
      this.camps = [];
      this.campGrid = new Map();
      const spacing = 36;
      for (let gx = -W.half + 60; gx < W.half - 60; gx += spacing) {
        for (let gz = -W.half + 60; gz < W.half - 60; gz += spacing) {
          const x = gx + (rng() - 0.5) * 24, z = gz + (rng() - 0.5) * 24;
          if (rng() < 0.08) continue;
          if (Math.hypot(x, z) < 80) continue;
          const zr = this.zoneAt(x, z);
          if (zr.f < 30) continue;
          const zone = this.zones[zr.i];
          if (this.roadDist(x, z) < 12) continue;
          if (dist2(x, z, zone.outpost[0], zone.outpost[1]) < 60 * 60) continue;
          if (zone.id === 'meadows' && dist2(x, z, zone.center[0], zone.center[1]) < 58 * 58) continue;
          if (dist2(x, z, zone.bossPos[0], zone.bossPos[1]) < 95 * 95) continue;
          if (zone.worldBossPos && dist2(x, z, zone.worldBossPos[0], zone.worldBossPos[1]) < 110 * 110) continue;
          if (zone.sites.some(s => dist2(x, z, s[0], s[1]) < 30 * 30)) continue;
          if (this.terrainHeight(x, z) < W.waterLevel + 0.5) continue; // no camps in lakes
          this.camps.push({ x, z, zone: zone.idx });
        }
        yield;
      }
      // Level each camp by distance from the zone's entrance (outpost) toward the far edge
      for (const zone of this.zones) {
        const own = this.camps.filter(c => c.zone === zone.idx);
        const ex = zone.id === 'meadows' ? 0 : zone.outpost[0];
        const ez = zone.id === 'meadows' ? 0 : zone.outpost[1];
        let maxD = 1;
        own.forEach(c => { c._d = Math.hypot(c.x - ex, c.z - ez); maxD = Math.max(maxD, c._d); });
        own.forEach((c) => {
          const t = Math.min(1, c._d / (maxD * 0.92));
          const span = zone.lv[1] - zone.lv[0];
          c.level = Math.max(zone.lv[0], Math.min(zone.lv[1], zone.lv[0] + Math.round(t * span + (rng() - 0.5) * 1.2)));
          const cands = zone.mobs.filter(m => c.level >= m.lv[0] && c.level <= m.lv[1]);
          const pick = (cands.length ? cands : zone.mobs)[Math.floor(rng() * (cands.length || zone.mobs.length))];
          c.mob = pick;
          // big packs in the open zones so AoE pulls / launches have crowds to work on;
          // the tighter forest / crypt / citadel keep smaller groups
          const tight = zone.id === 'whisperwood' || zone.id === 'catacombs' || zone.id === 'citadel' || c.level <= 3;   // + gentle starter camps
          c.count = tight ? 4 + Math.floor(rng() * 3) : 6 + Math.floor(rng() * 4);
        });
        // Named elites: take the farthest-from-road camp near their level
        zone.elites.forEach((el, ei) => {
          let best = null, bestS = -1;
          own.forEach((c) => {
            if (c.elite) return;
            const s = 100 - Math.abs(c.level - el.lv) * 30 + Math.min(this.roadDist(c.x, c.z), 120) + rng() * 20;
            if (s > bestS) { bestS = s; best = c; }
          });
          if (best) { best.elite = el; best.level = el.lv; best.count = 3; }
        });
        yield;
      }
      // Boss "camps"
      this.zones.forEach((zone) => {
        this.camps.push({ x: zone.bossPos[0], z: zone.bossPos[1], zone: zone.idx, boss: zone.boss, level: zone.boss.lv, count: 1, kind: 'boss' });
        if (zone.worldBoss) {
          this.camps.push({ x: zone.worldBossPos[0], z: zone.worldBossPos[1], zone: zone.idx, boss: zone.worldBoss, level: zone.worldBoss.lv, count: 1, kind: 'worldboss' });
        }
      });
      // The tracker, minimap and compass all look up the same kill targets.
      // Group once in camp order so distance ties resolve as in the full scan.
      this.campsByMob = new Map();
      this.camps.forEach((c, i) => {
        c.id = i;
        // nobody camps in Grimtooth's hollow (kept in the list, so every other camp keeps its number, level and pack)
        if (!c.kind && dist2(c.x, c.z, -1092, 340) < 50 * 50) return;
        if (c.mob && !c.elite) {
          let group = this.campsByMob.get(c.mob.type);
          if (!group) this.campsByMob.set(c.mob.type, group = []);
          group.push(c);
        }
        const key = Math.floor(c.x / 128) + ',' + Math.floor(c.z / 128);
        if (!this.campGrid.has(key)) this.campGrid.set(key, []);
        this.campGrid.get(key).push(c);
      });
    }

    campsNear(x, z, r) {
      const out = [];
      const r2 = r * r;
      for (let cx = Math.floor((x - r) / 128); cx <= Math.floor((x + r) / 128); cx++) {
        for (let cz = Math.floor((z - r) / 128); cz <= Math.floor((z + r) / 128); cz++) {
          const list = this.campGrid.get(cx + ',' + cz);
          if (!list) continue;
          for (let k = 0; k < list.length; k++) {
            const c = list[k];
            if (dist2(c.x, c.z, x, z) <= r2) out.push(c);
          }
        }
      }
      return out;
    }

    // Is (x,z) inside an impassable ridge (zone border away from a road pass) or off the map?
    blockedAt(x, z) {
      if (Math.abs(x) > W.half - 18 || Math.abs(z) > W.half - 18) return true;
      if (Math.hypot(x, z) < 300) return false;
      const zr = this.zoneAt(x, z);
      if (zr.f > W.borderBand * 0.5) return false;
      return this.roadDist(x, z) > W.gateWidth;
    }

    // ---- prop scatter per chunk (deterministic) ----
    chunk(cx, cz) {
      const key = cx + ',' + cz;
      let ch = this.chunkCache.get(key);
      if (ch) return ch;
      ch = { props: [], obstacles: [] };
      const size = W.chunk;
      const rng = mulberry32((Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ this.seed) >>> 0);
      const x0 = cx * size, z0 = cz * size;
      const czr = this.zoneAt(x0 + size / 2, z0 + size / 2, {});
      const zone = this.zones[czr.i];
      const props = zone.props;
      const keys = Object.keys(props);
      let total = 0;
      keys.forEach(k => { total += props[k]; });
      const attempts = Math.round(8 + total * 5);
      const zr = {};
      for (let a = 0; a < attempts + 10; a++) {
        const x = x0 + rng() * size, z = z0 + rng() * size;
        if (Math.abs(x) > W.half + 40 || Math.abs(z) > W.half + 40) continue;
        const tr = Math.hypot(x, z);
        if (tr < 78) continue;
        this.zoneAt(x, z, zr);
        const rd = this.roadDist(x, z);
        const edge = W.half - Math.max(Math.abs(x), Math.abs(z));
        if ((zr.f < W.borderBand * 0.62 && tr > 300 && rd > W.gateWidth + 4) || edge < 30) {
          const s = 7 + rng() * 9;
          ch.props.push({ t: 'ridge', x, z, r: rng() * 6.28, s, c: rng(), zone: zr.i });
          ch.obstacles.push({ x, z, r: s * 0.55 });
          continue;
        }
        if (a >= attempts) continue;
        if (rd < 9) continue;
        const pz = this.zones[zr.i];
        if (dist2(x, z, pz.outpost[0], pz.outpost[1]) < 42 * 42) continue;
        if (pz.id === 'meadows' && dist2(x, z, pz.center[0], pz.center[1]) < 42 * 42) continue;
        if (dist2(x, z, pz.bossPos[0], pz.bossPos[1]) < 52 * 52) continue;
        if (pz.worldBossPos && dist2(x, z, pz.worldBossPos[0], pz.worldBossPos[1]) < 64 * 64) continue;
        if (pz.sites.some(s => dist2(x, z, s[0], s[1]) < 16 * 16)) continue;
        // choose prop type from that point's zone weights
        const pp = pz.props;
        const pk = Object.keys(pp);
        let tw = 0; pk.forEach(k => { tw += pp[k]; });
        let roll = rng() * tw, t = pk[0];
        for (let q = 0; q < pk.length; q++) { roll -= pp[pk[q]]; if (roll <= 0) { t = pk[q]; break; } }
        const near = this.campsNear(x, z, 9);
        if (near.length && t !== 'flower') continue;
        const s = PROP_SCALE[t] ? PROP_SCALE[t][0] + rng() * (PROP_SCALE[t][1] - PROP_SCALE[t][0]) : 1;
        const isTree = TREE_TYPES[t] === 1;
        // trees & flowers only on walkable, gentle ground (shared terrain heights)
        if ((isTree || t === 'flower' || t === 'mushroom') && (this.terrainSlope(x, z) > 0.5 || this.terrainHeight(x, z) < W.waterLevel + 0.4)) continue;
        // nothing but rocks stands in the lakes (cacti, crystals, ruins, bones, pylons...)
        if (!ROCKY[t] && this.terrainHeight(x, z) < W.waterLevel + 0.35) continue;
        const pr = rng() * 6.28, pc = rng();
        // A high maple canopy with gaps for the old pines. Only the visual form
        // changes: keep the original footprint, camp clearings and random stream.
        const wood = pz.id === 'whisperwood' && (t === 'oak' || t === 'pine');
        if (!inLandmarkClear(x, z)) {
          const kind = wood && t === 'pine' && pc < .38 ? 'oak' : t;
          const size = wood ? s * (1.46 + .63 * (pr / 6.28)) : s;
          ch.props.push({ t: kind, x, z, r: pr, s: size, c: pc, zone: zr.i });
          const or = PROP_COLLIDE[t];
          if (or) ch.obstacles.push({ x, z, r: wood && kind === 'oak' ? PROP_COLLIDE.oak * size : or * s });   // as wide as the trunk you see
        }
        if (isTree && t !== 'snowpine' && t !== 'deadtree') {
          // undergrowth bushes: separate seeded stream so every other prop keeps its place
          const brng = mulberry32(((Math.round(x * 16) * 73856093) ^ (Math.round(z * 16) * 19349663)) >>> 0);
          if (brng() < (wood ? .83 : .55)) {
            const nb = 1 + Math.floor(brng() * 2);
            for (let k = 0; k < nb; k++) {
              const ang = brng() * 6.283, rad = 2.2 + brng() * 2.4 * s;
              const bx = x + Math.cos(ang) * rad, bz = z + Math.sin(ang) * rad;
              if (this.roadDist(bx, bz) < 7 || this.terrainHeight(bx, bz) < W.waterLevel + 0.3 || inLandmarkClear(bx, bz)) continue;
              // A taller heart and a low skirt, leaving the verges open.
              const spread = wood ? (k ? .87 : 1.15 + .42 * pc) : 1;
              ch.props.push({ t: 'bush', x: bx, z: bz, r: brng() * 6.28, s: (.7 + brng() * .6) * spread, c: brng(), zone: zr.i });
            }
          }
        }
        if (isTree) {
          // small glowing wildflower clusters and pebble rocks around the trunk
          const flowery = (pp.flower || 0) > 0 || zr.i <= 1;
          if (flowery && rng() < 0.6) {
            const n = 3 + Math.floor(rng() * 5);
            const fc = rng();
            for (let k = 0; k < n; k++) {
              const ang = rng() * 6.283, rad = 1.6 + rng() * 2.6 * s;
              const fx = x + Math.cos(ang) * rad, fz = z + Math.sin(ang) * rad;
              const fr = rng() * 6.28, fs = 0.7 + rng() * 0.5, fcol = (fc + rng() * 0.25) % 1;
              if (this.roadDist(fx, fz) < 7 || this.terrainHeight(fx, fz) < W.waterLevel + 0.3 || inLandmarkClear(fx, fz)) continue;
              ch.props.push({ t: 'flower', x: fx, z: fz, r: fr, s: fs, c: fcol, zone: zr.i });
            }
          }
          if (rng() < 0.38) {
            const n = 1 + Math.floor(rng() * 2);
            for (let k = 0; k < n; k++) {
              const ang = rng() * 6.283, rad = 1.8 + rng() * 2.2;
              const rx = x + Math.cos(ang) * rad, rz = z + Math.sin(ang) * rad;
              const rs = 0.45 + rng() * 0.45, rr = rng() * 6.28, rc = rng();
              if (this.roadDist(rx, rz) < 8 || inLandmarkClear(rx, rz)) continue;
              ch.props.push({ t: 'rock', x: rx, z: rz, r: rr, s: rs, c: rc, zone: zr.i });
              ch.obstacles.push({ x: rx, z: rz, r: PROP_COLLIDE.rock * rs });
            }
          }
        }
      }
      // Drifts of flowers beside the roads, one kind to a drift, with a bush here and there. A stream of their own,
      // and nothing to bump into, so every other prop and every wall stays where it was.
      {
        const q = mulberry32((Math.imul(cx + 911, 73856093) ^ Math.imul(cz + 577, 19349663)) >>> 0);
        for (let i = 0, made = 0; i < 26 && made < 3; i++) {
          const x = (cx + q()) * size, z = (cz + q()) * size, rd = this.roadDist(x, z), fc = q(), n = 7 + Math.floor(q() * 7);
          if (rd < 5.6 || rd > 9.5 || Math.hypot(x, z) < 58) continue;
          const pz = this.zones[this.zoneAt(x, z).i], lush = pz.id === 'meadows' || pz.id === 'whisperwood';
          if (!lush && !(pz.id === 'catacombs' && fc < 0.4) || dist2(x, z, pz.outpost[0], pz.outpost[1]) < 30 * 30 || this.terrainSlope(x, z) > 0.4) continue;
          made++;
          for (let k = 0; k <= n; k++) {
            const a = q() * 6.283, r = 0.2 + 2.1 * Math.sqrt(q()), fx = x + Math.cos(a) * r * 1.5, fz = z + Math.sin(a) * r, s = q(), t = k < n ? 'flower' : 'bush';
            if (k === n && s < 0.5 || this.roadDist(fx, fz) < 5 || this.terrainHeight(fx, fz) < W.waterLevel + 0.4 || inLandmarkClear(fx, fz)) continue;
            ch.props.push({ t, x: fx, z: fz, r: a * 3, s: k < n ? 0.75 + s * 0.6 : 0.5 + s * 0.4, c: k < n ? (fc + s * 0.06) % 1 : s, zone: pz.idx });
          }
        }
      }
      // Decorative ruins at explore sites
      this.zones.forEach((pz) => {
        pz.sites.forEach((s, si) => {
          if (Math.floor(s[0] / size) !== cx || Math.floor(s[1] / size) !== cz) return;
          for (let k = 0; k < 7; k++) {
            const a = (k / 7) * Math.PI * 2;
            const px = s[0] + Math.cos(a) * 9, pzz = s[1] + Math.sin(a) * 9;
            if (pz.id !== 'whisperwood') ch.props.push({ t: 'pillar', x: px, z: pzz, r: a, s: 0.9 + (k % 3) * 0.25, c: 0.3, zone: pz.idx });
            ch.obstacles.push({ x: px, z: pzz, r: 0.75 });
          }
          if (pz.id === 'whisperwood' && si === 1) ch.obstacles.push({ x: s[0], z: s[1], r: 4.3 });   // the Moonwell's basin (mmo_moonwell.js)
        });
      });
      this.chunkCache.set(key, ch);
      return ch;
    }
  }

  // Handcrafted landmark prop-clear footprints [cx, cz, clearR] so procedural rocks/crystals/pillars never clip inside setpieces
  const LANDMARK_CLEARS = [
    [-980.0, 2180.0, 48.0],    // Rift Depths sealed chamber (mmo_depths.js)
    [-24.0, 66.0, 8.8],       // Meadows Old Windmill
    [26.0, 71.0, 8.2],        // Meadows Fairy Ring
    [16.5, 126.0, 10.0],      // Meadows Wayside Stone Arch
    [-1203.8, 740.5, 11.5],   // Whisperwood Gate
    [-1092.0, 340.0, 21.0],   // Whisperwood Grimtooth's hollow (mmo_whisperwood.js HOLLOW)
    [-1431.0, 601.5, 11.0],   // Whisperwood Sylvan Shrine
    [-1489.3, -393.5, 11.5],  // Catacombs Crypt Gate
    [-1592.5, -239.4, 11.0],  // Catacombs Ossuary Shrine
    [-406.7, -1474.5, 22.0],  // Badlands Sandstone Aqueduct (full 3-bay span)
    [-268.6, -1661.3, 11.0],  // Badlands Solar Obelisk Waystation
    [914.1, -1289.3, 11.8],   // Frostpeak Ice-Bridge Arch
    [823.3, -1359.5, 11.0],   // Frostpeak Runic Cairn
    [1606.5, 133.7, 11.8],    // Astral Breach Rift Gate
    [1551.0, 368.7, 11.0],    // Astral Breach Crystal Relay
    [1203.2, 1330.2, 11.8],   // Infernal Obsidian Horn-Gate
    [1501.2, 1588.5, 11.0],   // Infernal Titan Blade Crater
    [18.3, 1928.0, 11.8],     // Chrono Citadel Clock-Arch
    [-131.7, 1887.0, 11.0]    // Chrono Citadel Astrolabe Orrery
  ];
  // Level ceremonial ground pads [cx, cz, flatIn, flatOut] for off-road shrine daises & wide aqueduct piers
  const LANDMARK_FLATS = [
    [-1431.0, 601.5, 11.0, 23.0],
    [-1092.0, 340.0, 23.0, 40.0],   // Grimtooth's hollow: a level floor with the woods rising round it
    [-1592.5, -239.4, 11.0, 23.0],
    [-406.7, -1474.5, 20.0, 34.0],
    [-268.6, -1661.3, 11.0, 23.0],
    [823.3, -1359.5, 11.0, 23.0],
    [1551.0, 368.7, 11.0, 23.0],
    [1501.2, 1588.5, 11.0, 23.0],
    [-131.7, 1887.0, 11.0, 23.0]
  ];
  function inLandmarkClear(x, z) {
    for (let i = 0; i < LANDMARK_CLEARS.length; i++) {
      const c = LANDMARK_CLEARS[i];
      const dx = x - c[0], dz = z - c[1];
      if (dx * dx + dz * dz <= c[2] * c[2]) return true;
    }
    return false;
  }

  const PROP_SCALE = {
    pine: [0.9, 1.5], snowpine: [0.9, 1.6], oak: [0.85, 1.4], deadtree: [0.8, 1.3], rock: [0.7, 1.6],
    boulder: [1.2, 2.2], flower: [0.8, 1.3], mushroom: [0.8, 1.8], cactus: [0.8, 1.4], grave: [0.8, 1.2],
    pillar: [0.8, 1.4], crystal: [0.8, 1.8], icespike: [0.8, 1.9], lavarock: [0.8, 1.7], bones: [0.9, 1.5],
    mesa: [0.9, 1.6], pylon: [0.9, 1.3]
  };
  const TREE_TYPES = { oak: 1, pine: 1, snowpine: 1, deadtree: 1 };
  const ROCKY = { rock: 1, boulder: 1, lavarock: 1, ridge: 1, mesa: 1 };
  const PROP_COLLIDE = {
    pine: 0.45, snowpine: 0.45, oak: 0.5, deadtree: 0.35, rock: 0.75, boulder: 1.5, mushroom: 0.4,
    cactus: 0.45, grave: 0.35, pillar: 0.7, crystal: 0.55, icespike: 0.6, lavarock: 0.85, mesa: 7.5, pylon: 0.75
  };


  // ---------------------------------------------------------------------------
  // Seeded 2D simplex noise (Gustavson). The permutation table is shuffled by a
  // seeded PRNG, so the same seed gives the same terrain everywhere.
  // ---------------------------------------------------------------------------
  const GRAD = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
  function buildPerm(seed) {
    const rng = mulberry32(seed >>> 0);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    const perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    return perm;
  }
  function simplex2(perm, xin, yin) {
    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s), j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const x0 = xin - (i - t), y0 = yin - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let n0 = 0, n1 = 0, n2 = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) { const g = GRAD[perm[ii + perm[jj]] & 7]; t0 *= t0; n0 = t0 * t0 * (g[0] * x0 + g[1] * y0); }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) { const g = GRAD[perm[ii + i1 + perm[jj + j1]] & 7]; t1 *= t1; n1 = t1 * t1 * (g[0] * x1 + g[1] * y1); }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) { const g = GRAD[perm[ii + 1 + perm[jj + 1]] & 7]; t2 *= t2; n2 = t2 * t2 * (g[0] * x2 + g[1] * y2); }
    return 70 * (n0 + n1 + n2); // ~[-1, 1]
  }

  // ---------------------------------------------------------------------------
  // TERRAIN. Rolling hills + two-tier plateaus with cliff edges + carved valleys,
  // flattened around the town spawn, roads, outposts and arenas (so navigation and
  // boss fights stay on level ground), with mountain ranges along zone borders.
  // ---------------------------------------------------------------------------
  WorldGen.prototype.initTerrain = function () {
    this.perm = buildPerm(this.seed * 7919 + 17);
  };

  WorldGen.prototype.terrainBase = function (x, z) {
    const P = this.perm || (this.initTerrain(), this.perm);
    // rolling hills (3 octaves)
    let hills = 0, amp = 1, f = 1 / 360, norm = 0;
    for (let o = 0; o < 3; o++) { hills += amp * simplex2(P, x * f + o * 31.7, z * f - o * 17.3); norm += amp; amp *= 0.5; f *= 2.1; }
    hills = (hills / norm) * 9;
    const swell = simplex2(P, x / 1150 + 5.1, z / 1150 - 2.7) * 5;
    // plateaus: terraced steps with steep (rocky) edges
    const p = simplex2(P, x / 640 + 13.1, z / 640 - 7.7);
    const plateau = smooth(0.36, 0.385, p) * 7 + smooth(0.6, 0.62, p) * 5;
    // valleys: ridged noise carves long winding lowlands
    const v = 1 - Math.abs(simplex2(P, x / 520 - 3.3, z / 520 + 9.2));
    const valley = smooth(0.84, 0.98, v) * 7.5;
    return hills + swell + plateau - valley;
  };

  // zr = zoneAt(x,z) result, rd = roadDist(x,z). Split out so bulk baking can reuse them.
  WorldGen.prototype.heightFromParts = function (x, z, zr, rd) {
    const base = this.terrainBase(x, z);
    const d0 = Math.hypot(x, z);
    const near = (pt, a, b) => (pt ? 1 - smooth(a, b, Math.hypot(x - pt[0], z - pt[1])) : 0);
    const roadFlat = 1 - smooth(8, 40, rd);
    let flat = Math.max(1 - smooth(85, 170, d0), roadFlat);
    const zone = this.zones[zr.i];
    flat = Math.max(flat, near(zone.outpost, 55, 110), near(zone.center, 45, 95), near(zone.bossPos, 42, 90), near(zone.worldBossPos, 50, 100), near(zone.waypoint, 20, 40));
    for (let k = 0; k < zone.sites.length; k++) flat = Math.max(flat, near(zone.sites[k], 16, 38));
    for (let k = 0; k < LANDMARK_FLATS.length; k++) {
      const lf = LANDMARK_FLATS[k];
      if (Math.abs(x - lf[0]) < lf[3] && Math.abs(z - lf[1]) < lf[3]) {
        flat = Math.max(flat, 1 - smooth(lf[2], lf[3], Math.hypot(x - lf[0], z - lf[1])));
      }
    }
    // mountain ranges on impassable zone borders and the world rim (never across a road pass)
    const edge = W.half - Math.max(Math.abs(x), Math.abs(z));
    let mtn = d0 > 300 ? 1 - smooth(W.borderBand * 0.15, W.borderBand * 1.9, zr.f) : 0;
    mtn = Math.max(mtn, 1 - smooth(15, 110, edge)) * (1 - roadFlat);
    const peaks = 22 + 10 * simplex2(this.perm, x / 90, z / 90);
    let h = (base + mtn * peaks) * (1 - flat);
    // valleys below sea level become shallow, wadeable lakes (max ~1.5 m deep)
    const bed = W.waterLevel - 1.5;
    if (h < bed) h = bed + (h - bed) * 0.12;
    return h;
  };

  // >0 where the ground is under water (metres of water above the terrain)
  WorldGen.prototype.waterDepth = function (x, z) {
    return W.waterLevel - this.terrainHeight(x, z);
  };

  // rise/run over ~3 m using the shared height function (0 = flat, 1 = 45°)
  WorldGen.prototype.terrainSlope = function (x, z) {
    const d = 1.5;
    const hx = this.terrainHeight(x + d, z) - this.terrainHeight(x - d, z);
    const hz = this.terrainHeight(x, z + d) - this.terrainHeight(x, z - d);
    return Math.hypot(hx, hz) / (2 * d);
  };

  WorldGen.prototype.terrainHeight = function (x, z) {
    const zr = this.zoneAt(x, z, {});
    return this.heightFromParts(x, z, zr, this.roadDist(x, z));
  };

  // Bake the whole world's ground once: splat control maps (tint + road, 4 ground weights),
  // the minimap colours and the height grid. ~1.3 M samples, so the page runs it in a worker
  // (ground_worker.js) and caches the result; buildWorldGround() falls back to calling it inline.
  const GROUND_BASE = [[0.36, 0.58, 0.27], [0.5, 0.52, 0.52], [0.36, 0.42, 0.62], [0.84, 0.72, 0.52]];
  function groundRes() { return Math.round(768 * W.half / 1600 / 16) * 16; }   // ~4.2 m per texel
  // bakes rows j0..j1-1 (default: all); several workers can each take a band, then mergeGround()
  function bakeGround(wg, j0, j1) {
    const N = groundRes(), half = W.half;
    j0 = j0 || 0; j1 = j1 === undefined ? N : j1;
    const R = j1 - j0;
    const ctrlA = new Uint8Array(R * N * 4), ctrlB = new Uint8Array(R * N * 4);
    const map = new Uint8ClampedArray(R * N * 4), heights = new Float32Array(R * N);
    const zr = {}, BASE = GROUND_BASE;
    for (let j = j0; j < j1; j++) {
      const z = ((j + 0.5) / N) * 2 * half - half;
      for (let i = 0; i < N; i++) {
        const x = ((i + 0.5) / N) * 2 * half - half;
        wg.zoneAt(x, z, zr);
        const zA = wg.zones[zr.i], zB = wg.zones[zr.j];
        const blend = 0.5 * (1 - smooth(0, 40, zr.f));
        const mN = fbm(x * 0.012, z * 0.012, 5, 2);
        const tA = [0, 1, 2].map(k => zA.tint[k] + (zA.tint2[k] - zA.tint[k]) * mN);
        const tB = [0, 1, 2].map(k => zB.tint[k] + (zB.tint2[k] - zB.tint[k]) * mN);
        let tint = [0, 1, 2].map(k => tA[k] * (1 - blend) + tB[k] * blend);
        let wts = [0, 1, 2, 3].map(k => zA.ground[k] * (1 - blend) + zB.ground[k] * blend);
        const rd = wg.roadDist(x, z);
        heights[(j - j0) * N + i] = wg.heightFromParts(x, z, zr, rd);
        const edge = half - Math.max(Math.abs(x), Math.abs(z));
        const ridge = (Math.hypot(x, z) > 300 && rd > W.gateWidth) ? 1 - smooth(W.borderBand * 0.3, W.borderBand * 1.1, Math.min(zr.f, edge)) : 1 - smooth(10, 40, edge);
        if (ridge > 0) {
          wts = wts.map((w, k) => w * (1 - ridge) + (k === 1 ? ridge : 0));
          tint = tint.map(t => t * (1 - ridge * 0.45));
        }
        const road = 1 - smooth(4.5, 8.5, rd);
        const o = ((j - j0) * N + i) * 4;
        ctrlA[o] = Math.min(255, tint[0] / 1.6 * 255);
        ctrlA[o + 1] = Math.min(255, tint[1] / 1.6 * 255);
        ctrlA[o + 2] = Math.min(255, tint[2] / 1.6 * 255);
        ctrlA[o + 3] = road * 255;
        const ws = wts[0] + wts[1] + wts[2] + wts[3] || 1;
        for (let k = 0; k < 4; k++) ctrlB[o + k] = (wts[k] / ws) * 255;
        let r = 0, g = 0, b = 0;
        for (let k = 0; k < 4; k++) { const w = wts[k] / ws; r += BASE[k][0] * w; g += BASE[k][1] * w; b += BASE[k][2] * w; }
        r *= tint[0]; g *= tint[1]; b *= tint[2];
        if (ridge > 0.5) { r *= 0.55; g *= 0.5; b *= 0.5; }
        if (road > 0.4) { r = r * 0.4 + 0.72 * 0.6; g = g * 0.4 + 0.62 * 0.6; b = b * 0.4 + 0.46 * 0.6; }
        if (zr.f < 2.5 && ridge < 0.5) { r *= 0.75; g *= 0.75; b *= 0.75; }
        map[o] = r * 255; map[o + 1] = g * 255; map[o + 2] = b * 255; map[o + 3] = 255;   // flipped in mergeGround
      }
    }
    return { N, seed: W.seed, half, j0, j1, ctrlA, ctrlB, map, heights };
  }
  // joins row bands into the full textures; the map is flipped so north (−z) is at the top
  function mergeGround(parts) {
    const N = parts[0].N;
    const ctrlA = new Uint8Array(N * N * 4), ctrlB = new Uint8Array(N * N * 4);
    const map = new Uint8ClampedArray(N * N * 4), heights = new Float32Array(N * N);
    parts.forEach((p) => {
      ctrlA.set(p.ctrlA, p.j0 * N * 4); ctrlB.set(p.ctrlB, p.j0 * N * 4); heights.set(p.heights, p.j0 * N);
      for (let j = p.j0; j < p.j1; j++) map.set(p.map.subarray((j - p.j0) * N * 4, (j - p.j0 + 1) * N * 4), (N - 1 - j) * N * 4);
    });
    return { N, seed: parts[0].seed, half: parts[0].half, ctrlA, ctrlB, map, heights };
  }

  // Shared, lazily built world for code that only needs heights (e.g. a server)
  let shared = null;
  function sharedWorld() { return shared || (shared = new WorldGen()); }
  function getTerrainHeight(x, z) { return sharedWorld().terrainHeight(x, z); }
  function getWaterDepth(x, z) { return sharedWorld().waterDepth(x, z); }

  return { mulberry32, hash2, vnoise, fbm, smooth, dist2, WorldGen, PROP_SCALE, PROP_COLLIDE, buildPerm, simplex2, getTerrainHeight, getWaterDepth, WATER_LEVEL: W.waterLevel, sharedWorld, bakeGround, mergeGround, groundRes };
});
