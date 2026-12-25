/* =============================================================================
 * Chrono-Rift — Rift Depths: an endless dungeon for Level 50 heroes
 *
 *  A sealed dungeon chamber of its own (a walled stone hall hidden in the far north of the Chrono
 *  Citadel, no camps or props inside, dark sky, darkness beyond the walls while inside). The way in is
 *  the Depths Gate east of the Bastion's walls (walk into it at Level 50), the quest-tracker button or
 *  the Level 50 invitation; the way out is the Exit arch on the chamber's north wall (back to the gate),
 *  the tracker's Leave button, or falling. Floor after floor with no timer: every floor is a pack of
 *  monsters from a late-game zone (a new one every 10 floors: Badlands → Frostpeak → Breach → Infernal →
 *  Citadel → again, the braziers take its colour); every 5th floor is led by a ☠ Depth Warden.
 *  Clearing a floor opens a portal in the middle: step in to go down.
 *  Each band has its own outline, floor lines, light and haze on the same circle (see DRUMS): torn banners,
 *  ice ribs, floating stone, furnace shutters, a broken clock. The gate at the way out is the same everywhere,
 *  and on Warden floors something rises beyond the wall (SIGNS).
 *  Level 50s are told: an invitation card on reaching 50 (and once a day until their first run), a
 *  light beam over the gate, a minimap marker, and a NEW tag on the tracker button.
 *  • SCALING: monsters are Level 50, +12% health and +9% damage per floor (on top of the zone pack).
 *    Depths monsters ignore the World Tier, so every hero climbs the same ladder.
 *  • MODIFIERS: every 3rd floor (not boss floors) rolls one: Swift, Ironclad, Frenzied, Swarm, Elite
 *    Pack or Bounty.
 *  • REWARDS: every floor gold and an item; boss floors a chest (3 items, Epic or better, Legendary
 *    chance), Chrono Shards from Floor 10, and from Floor 20 a growing chance of a Chrono piece.
 *    A cleared floor heals 30%.
 *  • CHECKPOINTS: a new run starts at Floor 1 or at the last checkpoint reached (6, 11, 16 …: the floor
 *    after each boss floor cleared).
 *  • HALL OF FAME: the "Depths" tab (mmo_fame.js / cloud fame.js, field dp): deepest floor cleared.
 *  Co-op: solo or the realm host only (the monsters are built from their ids on every client).
 *
 *  Save: mmoState.depths = { best, runs, last }
 *  Off switch: ?depths=0 (or localStorage cr_depths_off = 1). Test: ?dpfloor=N starts runs at floor N.
 * ============================================================================= */
(function () {
  'use strict';
  if (typeof ChronoRiftCoOpGame === 'undefined' || !window.MMO) return;
  const QP = new URLSearchParams(location.search);
  let off = QP.get('depths') === '0';
  try { if (localStorage.getItem('cr_depths_off') === '1') off = true; } catch (e) { /* storage blocked */ }
  window.CR_DEPTHS = { off };
  if (off) return;

  const GP = ChronoRiftCoOpGame.prototype;
  const M = window.MMO;
  const CAP = (M.WORLD && M.WORLD.levelCap) || 50;
  const HP_GROW = 1.12, DMG_GROW = 1.09, ARENA = 15, WALL_R = 24;
  // the chamber (props cleared in world_core LANDMARK_CLEARS, camps switched off around it) and the gate
  const CH = { x: -980, z: 2180 }, ENTRY = { x: -980, z: 2189 }, EXIT = { x: -980, z: 2159 };
  const GATE = { x: 35, z: 10 }, GATE_OUT = { x: 31, z: 10 };
  const inCh = (x, z, pad) => Math.hypot(x - CH.x, z - CH.z) < WALL_R + (pad || 0);
  const ZONES = ['badlands', 'frostpeak', 'breach', 'infernal', 'citadel'];
  const BANDS = ['The Scorched Depths', 'The Frozen Depths', 'The Shattered Depths', 'The Burning Depths', 'The Fallen Depths'];
  const MODS = [
    { id: 'swift', name: 'Swift', icon: '💨', d: 'Monsters move 35% faster' },
    { id: 'iron', name: 'Ironclad', icon: '🛡️', d: 'Monsters have 60% more health' },
    { id: 'fury', name: 'Frenzied', icon: '🔥', d: 'Monsters deal 30% more damage' },
    { id: 'swarm', name: 'Swarm', icon: '🐜', d: '50% more monsters' },
    { id: 'elite', name: 'Elite Pack', icon: '★', d: 'Every monster is an elite' },
    { id: 'bounty', name: 'Bounty', icon: '💰', d: 'Double gold and an extra item' }
  ];
  const DEP_ID = /^dep~([a-z0-9_]+)~(\d+)~(\d+)~(\d)~(\d+)~(-?\d+)~(-?\d+)~(\d+)$/;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const isBossFloor = (F) => F % 5 === 0;
  const modOf = (F) => (F % 3 === 0 && !isBossFloor(F) ? 1 + ((F * 7 + Math.floor(F / 10) * 3) % MODS.length) : 0);   // 0 = none
  const _v = window.THREE ? new THREE.Vector3() : null;

  // ---- the five looks of the drum ---------------------------------------------------------------------
  // The floor (a circle) and the walls' footprint never change. What stands on that footprint does: torn banners,
  // ice ribs, floating stone, furnace shutters, a broken clock. Each band is one merged mesh plus one for what
  // glows; all of them share the same three materials, so changing band only changes the geometry.
  // Colours below are linear reflectance. Floors are lighter or darker than the band's own monsters on purpose.
  const SECT = 36, SIGN_A = 232, EXIT_A = 270;
  const LOOKS = [
    { floor: [1.78, 1.66, 1.10], dais: [2.0, 1.8, 1.15], skirt: 0x0d0805, flame: 0xffa348, up: 0xe8c39a, down: 0x6e4a30, fill: .92, key: 0xffd9a6, sun: 2.0, horizon: 0x8a4a22, zenith: 0x1c1116, haze: 0x3a2115, density: .010 },
    { floor: [.15, .28, .30], dais: [.24, .43, .46], skirt: 0x03070c, flame: 0x9fe4ff, up: 0xa9cdf2, down: 0x2b3f5c, fill: .90, key: 0xdcecff, sun: 1.8, horizon: 0x2f6a88, zenith: 0x071525, haze: 0x122a3a, density: .011 },
    { floor: [1.36, 1.54, 1.02], dais: [1.7, 1.9, 1.25], skirt: 0x090b0a, flame: 0xfff0cc, up: 0xd9e2d6, down: 0x59604f, fill: .95, key: 0xf6f3e2, sun: 1.95, horizon: 0x7d8f84, zenith: 0x1a2130, haze: 0x3b443f, density: .010 },
    { floor: [.90, 1.10, .92], dais: [1.15, 1.4, 1.15], skirt: 0x080304, flame: 0xff6a2a, up: 0xb9c3d4, down: 0x5a3c34, fill: .95, key: 0xffe2cc, sun: 1.9, horizon: 0x6e1f12, zenith: 0x12080c, haze: 0x26100e, density: .011 },
    { floor: [.94, 1.36, .96], dais: [1.4, 1.3, .68], skirt: 0x03090a, flame: 0x59f2e0, up: 0xc2e4dc, down: 0x3f5c55, fill: .98, key: 0xfff0d2, sun: 1.95, horizon: 0x1f6f6a, zenith: 0x081420, haze: 0x123432, density: .010 }
  ];
  const SKYS = LOOKS.map((L) => ({ horizon: L.horizon, zenith: L.zenith, nebula: 0x2a1f40, fog: L.haze, density: L.density }));

  // A drum in ten-degree slices. Each piece belongs to one slice, so the arc between the lens and the hero can be
  // left out with a draw range: no material swaps, no extra draws.
  class Drum {
    constructor(seed) {
      this.S = Array.from({ length: SECT }, () => ({ w: [], d: [], g: [] }));   // indices: wall (thins out), above and beyond it (left out), glow
      this.v = []; this.gv = []; this.i = 0;
      this.m = new THREE.Matrix4(); this.f = new THREE.Matrix4(); this.e = new THREE.Euler(); this.q = new THREE.Quaternion();
      this.one = new THREE.Vector3(1, 1, 1); this.t = new THREE.Vector3();
      this.rnd = window.ChronoWorld && ChronoWorld.mulberry32 ? ChronoWorld.mulberry32(seed) : Math.random;
    }
    // stand at an angle on the circle: x runs along the wall, y up, z toward the middle
    at(deg, r) {
      const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      this.f.makeRotationY(Math.atan2(-c, -s)).setPosition(c * r, 0, s * r);
      this.sec = ((Math.floor(deg / 10) % SECT) + SECT) % SECT;
      return this;
    }
    _put(o) {
      this.e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
      this.m.compose(this.t.set(o.x || 0, o.y || 0, o.z || 0), this.q.setFromEuler(this.e), this.one).premultiply(this.f);
    }
    // what a colour is made of (0 stone, 1 metal, 2 ice, 3 cloth): whole tiles added to the brick sheet, so its picture stays the same
    of(kind, col) { this.mt = kind !== 'g' && this.is && this.is.get(col) || 0; }
    // one flat face: 3 or 4 corners, anticlockwise, colours per corner if given
    face(kind, P, col, uv, cols) {
      const g = kind === 'g', V = g ? this.gv : this.v, at = V.length / 11, I = this.S[this.sec][kind];
      const Q = P.map((p) => new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(this.m));
      const ax = Q[1].x - Q[0].x, ay = Q[1].y - Q[0].y, az = Q[1].z - Q[0].z, L = Q[Q.length - 1], bx = L.x - Q[0].x, by = L.y - Q[0].y, bz = L.z - Q[0].z;
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const n = Math.hypot(nx, ny, nz) || 1; nx /= n; ny /= n; nz /= n;
      for (let k = 0; k < Q.length; k++) {
        const c = cols ? cols[k] : col, y = Q[k].y, ao = g ? 1 : .66 + .34 * Math.min(1, Math.max(0, y) / 4), u = uv ? uv[k] : null;
        // one spot inside a brick reads as plain stone, ice or iron: the joints are the wall texture's own
        V.push(Q[k].x, y, Q[k].z, nx, ny, nz, c[0] * ao, c[1] * ao, c[2] * ao, (u ? u[0] : .066) + (this.mt || 0) * 8, u ? u[1] : .459);
      }
      I.push(at, at + 1, at + 2); if (Q.length === 4) I.push(at, at + 2, at + 3);
    }
    // a block standing on its base (o.mid: centred). o.tx/o.tz narrow the top, o.sx/o.sz shift it, o.hi colours it
    box(kind, w, h, d, col, o = {}) {
      this._put(o); this.of(kind, col);
      const y0 = o.mid ? -h / 2 : 0, y1 = y0 + h, tx = o.tx == null ? 1 : o.tx, tz = o.tz == null ? 1 : o.tz, X = w / 2, Z = d / 2, sx = o.sx || 0, sz = o.sz || 0, hi = o.hi || col;
      const j = o.j == null ? .1 : o.j, k = 1 - j / 2 + this.rnd() * j, c0 = col.map((x) => x * k), c1 = hi.map((x) => x * k);
      const A = [[-X, y0, Z], [X, y0, Z], [X, y0, -Z], [-X, y0, -Z]], B = [[-X * tx + sx, y1, Z * tz + sz], [X * tx + sx, y1, Z * tz + sz], [X * tx + sx, y1, -Z * tz + sz], [-X * tx + sx, y1, -Z * tz + sz]];
      const wy = o.y || 0;
      for (let s = 0; s < 4; s++) {
        const t = (s + 1) % 4, lw = (s % 2 ? d : w) / 4.3, uv = o.brick ? [[0, (wy + y0) / 7.7], [lw, (wy + y0) / 7.7], [lw, (wy + y1) / 7.7], [0, (wy + y1) / 7.7]] : null;
        this.face(kind, [A[s], A[t], B[t], B[s]], col, uv, [c0, c0, c1, c1]);
      }
      if (tx > .02 || tz > .02) this.face(kind, B, c1);
      if (o.under) this.face(kind, [A[3], A[2], A[1], A[0]], c0);
    }
    // a round (or few-sided) post
    post(kind, n, r0, r1, h, col, o = {}) {
      this._put(o); this.of(kind, col); const hi = o.hi || col, T = [];
      for (let s = 0; s < n; s++) {
        const a = s / n * Math.PI * 2, b = (s + 1) / n * Math.PI * 2, y0 = o.mid ? -h / 2 : 0;
        const p = [Math.sin(a), Math.cos(a)], q = [Math.sin(b), Math.cos(b)];
        this.face(kind, [[p[0] * r0, y0, p[1] * r0], [q[0] * r0, y0, q[1] * r0], [q[0] * r1, y0 + h, q[1] * r1], [p[0] * r1, y0 + h, p[1] * r1]], col, null, [col, col, hi, hi]);
        T.push([p[0] * r1, y0 + h, p[1] * r1]);
      }
      if (r1 > .05) for (let s = 1; s < n - 1; s++) this.face(kind, [T[0], T[s], T[s + 1]], hi);
    }
    // a curved, tapering rib through [y, z, half width, half depth, x?]
    rib(kind, P, c0, c1, o = {}) {
      this._put(o); this.of(kind, c0); const n = P.length - 1, C = P.map((p, i) => c0.map((x, k) => x + (c1[k] - x) * i / n));
      const R = P.map((p) => { const x = p[4] || 0; return [[x - p[2], p[0], p[1] + p[3] * .3], [x, p[0], p[1] + p[3]], [x + p[2], p[0], p[1] + p[3] * .3], [x, p[0], p[1] - p[3]]]; });
      for (let i = 0; i < n; i++) for (let s = 0; s < 4; s++) { const t = (s + 1) % 4, a = s === 0 || s === 3 ? .82 : 1, c = [C[i], C[i], C[i + 1], C[i + 1]].map((q) => q.map((x) => x * a)); this.face(kind, [R[i][s], R[i][t], R[i + 1][t], R[i + 1][s]], null, null, c); }
    }
    // hanging cloth: a grid with a bend and a torn lower edge, seen from both sides
    cloth(kind, w, h, nx, ny, bend, tear, tint, o = {}) {
      this._put(o); this.mt = 3; const P = [], C = [];
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny, len = h * tear(i); P.push([(u - .5) * w * (1 - .08 * v), -len * v, bend(u, v)]); C.push(tint(u, len * v / h)); }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
        this.face(kind, [P[c], P[d], P[b], P[a]], null, null, [C[c], C[d], C[b], C[a]]); this.face(kind, [P[a], P[b], P[d], P[c]], null, null, [C[a], C[b], C[d], C[c]].map((q) => q.map((x) => x * .7)));
      }
    }
    // stones round part of a circle that stands upright in the frame
    wheel(kind, R, a0, a1, n, thick, deep, col, o = {}) {
      const da = (a1 - a0) / n;
      for (let i = 0; i < n; i++) { const a = (a0 + (i + .5) * da) * Math.PI / 180, L = Math.abs(da) * Math.PI / 180 * (R + thick / 2) * 1.04; this.box(kind, thick, L, deep, col, { mid: 1, x: (o.x || 0) + Math.cos(a) * R, y: o.y + Math.sin(a) * R, z: o.z || 0, rz: a, under: 1, j: o.j }); }
    }
    // to the graphics card: a slice list that runs round twice, so any arc is one stretch of it
    _geo(V, kinds, share) {
      const g = new THREE.BufferGeometry(), at = [0], I = [];
      if (share) for (const k of ['position', 'normal', 'color', 'uv']) g.setAttribute(k, share.getAttribute(k));
      else {
        const ib = new THREE.InterleavedBuffer(new Float32Array(V), 11);
        [['position', 3, 0], ['normal', 3, 3], ['color', 3, 6], ['uv', 2, 9]].forEach(([k, n, o]) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, n, o)));
      }
      for (let s = 0; s < SECT * 2; s++) { for (const k of kinds) for (const x of this.S[s % SECT][k]) I.push(x); at.push(I.length); }
      g.setIndex(new THREE.BufferAttribute(V.length / 11 > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1));
      g.userData.at = at; g.setDrawRange(0, at[SECT]);
      return g;
    }
  }
  // the arc of `n` slices from `from`, as a draw range
  const arc = (g, from, n) => { const a = g.userData.at, s = ((from % SECT) + SECT) % SECT; g.setDrawRange(a[s], a[s + n] - a[s]); };
  const nearDeg = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
  const mix3 = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);

  // Each builder stops after every bay, so it can be spread over many frames.
  const DRUMS = [
    // Scorched: a sun-bleached wall broken down to different heights, and a ring of war banners torn by the wind
    function* (B, low) {
      const st = [.27, .185, .105], dk = [.12, .075, .05], red = [.22, .028, .022], och = [.34, .18, .055], R = B.rnd;
      for (let i = 0; i < SECT; i++) {
        const a = i * 10 + 5, n = 3, broke = i % 3 === 1;
        B.at(a, 24.8); for (let k = 0; k < n; k++) B.box('w', 1.52, (broke ? 3.4 : 5.6) + R() * 1.9, 1.6, st, { x: (k - 1) * 1.48, brick: 1, hi: [.36, .25, .15] });
        if (!low) B.box('w', 1.1 + R(), .5 + R() * .6, .8, st, { x: (R() - .5) * 3, z: 1.1, ry: R() * 2, rx: .2 });
        yield;
      }
      for (let i = 0; i < 12; i++) {
        const a = 15 + i * 30, w = 3.5 + R() * .5, H = 14.2 + R() * 1.8, lean = (R() - .5) * .09, ph = R() * 6, long = [.5, .84, .66, .97, .58, .9, .74, .46].sort(() => R() - .5);
        B.at(a, 23.8); B.post('d', 6, .17, .12, H, dk, { rz: lean });
        B.box('d', w + .7, .16, .16, dk, { y: H - .8, x: -lean * H, mid: 1, rz: lean * 2 }); B.box('d', .5, 1.5, .12, och, { y: H - .1, x: -lean * H, tx: .02, j: 0 });
        B.cloth('d', w, H - 3.6, 7, low ? 5 : 8, (u, v) => .22 + Math.sin(v * 5 + u * 2 + ph) * .2 * v, (k) => long[k], (u, v) => (Math.abs(u - .5) < .1 || v < .06 ? och : mix3(red, [.10, .025, .02], v * .8)), { y: H - .85, x: -lean * H });
        yield;
      }
      if (!low) for (let i = 0; i < 9; i++) { B.at(20 + i * 40, 39 + R() * 4); B.post('d', 6, 6 + R() * 2, 4 + R(), 5 + R() * 4, dk, { hi: st }); B.post('d', 6, 3.4, 2.4, 6 + R() * 5, dk, { y: 5, hi: st }); yield; }
    },
    // Frozen: a low dark rim of rock inside the ribcage of something huge, frozen where it fell
    function* (B, low) {
      const rk = [.045, .075, .125], deep = [.03, .12, .24], pale = [.30, .56, .72], R = B.rnd; B.is = new Map([[deep, 2], [pale, 2]]);
      for (let i = 0; i < SECT; i++) {
        B.at(i * 10 + 5, 24.8); const h = 3.4 + R() * 1.6;
        B.box('w', 2.5, h, 1.7, rk, { x: -1.05, tx: .82, tz: .7, hi: [.09, .15, .23], rz: (R() - .5) * .1 }); B.box('w', 2.4, h * (.7 + R() * .5), 1.7, rk, { x: 1.1, tx: .7, tz: .6, hi: [.09, .15, .23], rz: (R() - .5) * .14 });
        yield;
      }
      for (let i = 0; i < 18; i++) {
        const a = i * 20 + 10, k = .92 + R() * .22; if (nearDeg(a, EXIT_A) < 8) continue;
        B.at(a, 24.3);
        B.rib('d', [[-.2, .2, .62, .6], [2.6 * k, -.5, .56, .55], [5.4 * k, -1.7, .5, .5], [8.4 * k, -2.5, .43, .46], [11.2 * k, -2.2, .34, .38], [13.8 * k, -.9, .24, .28], [15.8 * k, .8, .03, .04]], deep, pale);
        for (let s = -1; s < 2; s += 2) B.box('w', .5 + R() * .4, 1.5 + R() * 1.7, .5, deep, { x: s * (.8 + R() * .5), z: .1, tx: .04, tz: .04, rz: -s * .3, rx: -.12, hi: pale });
        B.box('g', .10, 2.6, .05, [.18, .55, .8], { x: 0, y: .3, z: .84, rx: -.24, j: 0 });
        yield;
      }
      if (!low) for (let i = 0; i < 12; i++) { const a = i * 30 + R() * 14; if (nearDeg(a, SIGN_A) < 14) continue; B.at(a, 37 + R() * 6); const h = 10 + R() * 9; B.box('d', 5, h, 4, rk, { tx: .06, tz: .06, sx: R() * 2 - 1, ry: R(), hi: [.17, .30, .42] }); yield; }
    },
    // Shattered: the wall has come apart; most of it hangs in the air and nothing holds it
    function* (B, low) {
      const st = [.23, .25, .20], hi = [.40, .43, .35], dk = [.10, .11, .095], R = B.rnd;
      for (let i = 0; i < SECT; i++) {
        const a = i * 10 + 5, up = i % 4 === 2 ? 2.1 : 0;
        B.at(a, 24.8); B.box('w', 2.3, 1.7 + R() * 1.3, 1.6, st, { x: -1.05, tx: .9, brick: 1, hi, rz: (R() - .5) * .06 }); B.box('w', 2.3, 1.2 + R() * 1.9, 1.6, st, { x: 1.1, tx: .84, brick: 1, hi, rz: (R() - .5) * .1 });
        B.box('d', 3.5 + R() * .7, 2.5 + R() * .9, 1.4, st, { y: 5.4 + up + R() * .8, z: -.2 - R(), mid: 1, rz: (R() - .5) * .36, ry: (R() - .5) * .4, rx: (R() - .5) * .24, tx: .92, brick: 1, under: 1, hi });
        if (i % 3 !== 0) B.box('d', 1.6 + R() * 1.4, 1.3 + R() * 1.5, 1.2, st, { x: R() * 2 - 1, y: 9.2 + up + R() * 1.8, z: -1.6 - R() * 1.6, mid: 1, rz: (R() - .5) * 1.1, ry: R() * 2, tx: .7, tz: .8, under: 1, hi });
        yield;
      }
      for (let i = 0; i < (low ? 7 : 12); i++) {                        // whole blocks of the place, upside down, tapering to a point
        const a = i * 30 + 12 + R() * 8, y = 11 + R() * 5, w = 4 + R() * 2.5; if (nearDeg(a, EXIT_A) < 16 || nearDeg(a, SIGN_A) < 18) continue;
        B.at(a, 33 + R() * 5); B.box('d', w, 1.8, w, st, { y, tx: .88, tz: .88, hi, ry: R() }); B.box('d', w * .16, 6 + R() * 3, w * .16, dk, { y: y - 6, tx: 6.1, tz: 6.1, hi: st, ry: 0 });
        yield;
      }
    },
    // Burning: iron shutters that open and close on the fire behind them, under a ring of chimneys
    function* (B, low) {
      const ir = [.060, .066, .080], ed = [.13, .14, .165], R = B.rnd; B.is = new Map([[ir, 1], [ed, 1]]);
      for (let i = 0; i < SECT; i++) {
        const a = i * 10 + 5, open = i % 3 === 0 ? .95 : i % 3 === 1 ? .62 : .34;
        B.at(a, 24.8);
        B.box('w', .62, 8.3, 1.5, ir, { x: -2.1, z: .1, hi: ed }); B.box('w', 4.5, .8, 1.7, ir, { y: 0, z: .02 }); B.box('w', 4.5, .9, 1.9, ed, { y: 7.3 });
        for (let k = 0; k < 4; k++) B.box('w', .98, 6.5, .16, ir, { x: -1.3 + k * .92, y: .8, z: .2, ry: open, hi: ed, j: .25 });
        if (open > .5) { B._put({ z: -.42 }); const c = open > .9 ? [.95, .30, .06] : [.62, .15, .03], t = c.map((x) => x * .22); B.face('g', [[-1.8, .8, 0], [2, .8, 0], [2, 7.3, 0], [-1.8, 7.3, 0]], null, null, [c, c, t, t]); }
        else B.box('w', 3.9, 6.5, .1, [.02, .018, .02], { y: .8, z: -.42 });
        yield;
      }
      for (let i = 0; i < 12; i++) {
        const a = i * 30, h = i % 2 ? 12.5 : 17.5; if (nearDeg(a, EXIT_A) < 16 || nearDeg(a, SIGN_A) < 10) continue;
        B.at(a, 28.4); B.post('d', 8, 1.7, 1.25, h, ir, { hi: ed }); B.post('d', 8, 1.55, 1.75, .8, ed, { y: h - .3 }); B.post('d', 8, 1.45, 1.45, .4, ed, { y: h * .55 });
        for (let k = 0; k < 4; k++) { const q = k * Math.PI / 2; B.box('d', .16, 1.3, .16, ed, { x: Math.sin(q) * 1.2, z: Math.cos(q) * 1.2, y: h + .4 }); }
        B.post('d', 8, 2.1, .2, 1, ir, { y: h + 1.6, hi: ed }); B.post('g', 8, 1.1, 1.1, .1, [.75, .2, .04], { y: h + .52 });
        yield;
      }
    },
    // Fallen: the inside of a great clock. Hour marks up the wall, teeth along its rim, and its dial in pieces outside
    function* (B, low) {
      const vg = [.055, .115, .105], vh = [.10, .19, .17], br = [.40, .27, .10], bd = [.17, .115, .05], R = B.rnd; B.is = new Map([[br, 1], [bd, 1]]);
      for (let i = 0; i < SECT; i++) {
        B.at(i * 10 + 5, 24.8); B.box('w', 4.45, 6.1, 1.6, vg, { hi: vh, j: .05 }); B.box('w', 4.5, .35, 1.9, bd, { y: 6.1 });
        if (i % 7 !== 3) B.box('w', 2.5, 1.7, 1.7, vh, { y: 6.4, tx: .66, hi: [.15, .25, .22] });
        yield;
      }
      for (let i = 0; i < 12; i++) {
        const a = i * 30; if (nearDeg(a, EXIT_A) < 8) continue; B.at(a, 23.9);
        const n = i % 3 === 0 ? 2 : 1; for (let k = 0; k < n; k++) B.box('w', .46, 4.6, .3, br, { x: (k - (n - 1) / 2) * .86, y: .9, j: 0, hi: [.52, .37, .15] });
        yield;
      }
      for (const [a, a0, a1, h] of [[50, -40, 205, 1], [130, 20, 290, -2.1], [322, -75, 150, .35], [188, 60, 250, 2.6]]) {
        B.at(a, 33); const n = low ? 16 : 26, w = a1 - a0;             // too wide for one slice: it leaves and comes back in one piece
        B.wheel('d', 8.6, a0, a1, n, 1.3, .9, br, { y: 9.4, j: .16 }); yield; B.wheel('d', 7.1, a0 + 12, a1 - 9, n, .3, .5, bd, { y: 9.4 }); yield;
        for (let t = Math.ceil(a0 / 30) * 30; t < a1; t += 30) { const q = t * Math.PI / 180; B.box('d', 1.5, .42, .5, br, { mid: 1, x: Math.cos(q) * 6, y: 9.4 + Math.sin(q) * 6, rz: q, under: 1 }); }
        for (let t = a0 + 5; t < a1; t += 15) { const q = t * Math.PI / 180; B.box('d', 1.1, 1.1, .8, bd, { mid: 1, x: Math.cos(q) * 9.7, y: 9.4 + Math.sin(q) * 9.7, rz: q, under: 1 }); }
        B.box('d', .5, 6.2, .3, bd, { y: 9.4, z: .4, rz: h, tx: .2 }); yield;
      }
    }
  ];

  // What rises beyond the wall when a Warden holds the floor (kept low and dark on every other floor)
  const SIGNS = [
    (B) => { const dk = [.055, .03, .025], hot = [1, .42, .08];          // a black sun on a mast
      B.post('d', 6, .7, .45, 13, dk); B.wheel('d', 4.6, 0, 360, 22, 1.5, .9, dk, { y: 17 }); B.wheel('g', 3.75, 0, 360, 30, .22, .5, hot, { y: 17, j: 0 });
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, L = i % 2 ? 2.4 : 4.4; B.box('d', 1.1, L, .5, dk, { x: Math.cos(a) * 5, y: 17 + Math.sin(a) * 5, rz: a - Math.PI / 2, tx: .03, hi: [.2, .07, .03] }); } },
    (B) => { const deep = [.03, .10, .2], pale = [.36, .66, .84];       // a crown of ice with a light frozen in it
      [[0, 23, 0, 2.6], [-3.6, 17, .16, 2], [3.5, 18.5, -.15, 2.1], [-6.6, 11, .32, 1.6], [6.5, 12, -.3, 1.7], [-1.9, 14, .07, 1.6], [2, 12.5, -.08, 1.6]].forEach(([x, h, rz, w], i) => B.box('d', w, h, w * .8, deep, { x, rz, z: i > 4 ? 1.5 : 0, tx: .03, tz: .03, ry: .5, hi: pale }));
      B.box('g', 1.7, 13, .7, [.05, .42, .70], { x: 0, y: 6, z: 1.9, tx: .05, sz: -1.2, hi: [.45, .95, 1], j: 0 });
      for (const [x, y, rz] of [[-3.6, 7, .16], [3.5, 7.6, -.15]]) B.box('g', .7, 7, .5, [.10, .42, .62], { x: x * .74, y, z: 1.3, rz, tx: .05, sz: -.6, hi: [.6, .92, 1], j: 0 }); },
    (B) => { const st = [.17, .19, .15], hi = [.42, .45, .37], lt = [1, .60, .17];   // a monolith that has torn loose, light in the breaks
      [[0, 3, 5.4, 5.6, .06], [.5, 9.4, 5.6, 5, -.07], [-.3, 15.2, 5, 6.4, .05]].forEach(([x, y, w, h, rz], i) => { B.box('d', w, h, 3, st, { x, y, rz, tx: i === 2 ? .45 : .94, tz: .9, under: 1, hi }); if (i < 2) B.box('g', w * .86, .9, 2.9, lt, { x: x + .2, y: y + h - .05, rz: rz * .4, j: 0 }); });
      for (let i = 0; i < 6; i++) B.box('d', 1.2, 1.5, 1, st, { mid: 1, x: (i % 2 ? 5 : -5) + (i - 3) * .3, y: 5 + i * 2.6, rz: i, ry: i * 2, under: 1, hi }); },
    (B) => { const ir = [.05, .052, .062], ed = [.14, .14, .16], hot = [1, .34, .05], ember = [.4, .06, .01];   // the furnace itself, doors open
      B.f.setPosition(B.f.elements[12], 8, B.f.elements[14]);                  // its mouth clears the shutters
      B.box('d', 14, 9, 3.2, ir, { y: -8 }); B.box('d', 13, 12, 3, ir, { tx: .84, hi: ed }); B.box('d', 11, 5, 3, ir, { y: 12, tx: .4, hi: ed });
      for (const s of [-1, 1]) { B.box('d', 1.8, 9, 1.8, ir, { x: s * 4.4, y: 12, rz: -s * .34, tx: .2, tz: .2, hi: ed }); B.box('d', 3.2, 8, .4, ed, { x: s * 5, y: 1.2, z: 2.6, ry: -s * .9 }); }
      B._put({ z: 1.56 }); const P = [[-3.2, 1.2, 0], [3.2, 1.2, 0], [3.2, 7.6, 0], [0, 10.6, 0], [-3.2, 7.6, 0]]; B.face('g', [P[0], P[1], P[2], P[4]], null, null, [hot, hot, ember, ember]); B.face('g', [P[4], P[2], P[3]], null, null, [ember, ember, ember]);
      for (let k = -2; k < 3; k++) B.box('d', .3, 9, .3, ir, { x: k * 1.25, y: 1, z: 1.8 }); },
    (B) => { const br = [.42, .29, .11], bd = [.15, .10, .045], lt = [.35, 1, .9];   // the dial whole again, both hands at midnight
      B.box('d', 4.6, 8, 2, bd, { tx: .6 }); B.wheel('d', 7.2, 0, 360, 30, 1.2, 1, br, { y: 15.4, j: .08 }); B.wheel('d', 1, 0, 360, 8, .8, .9, br, { y: 15.4 });
      for (let i = 0; i < 12; i++) { const q = i * Math.PI / 6; B.box('g', i % 3 ? 1 : 1.7, i % 3 ? .26 : .44, .4, lt, { mid: 1, x: Math.cos(q) * 5.5, y: 15.4 + Math.sin(q) * 5.5, rz: q, j: 0 }); }
      B.box('d', .6, 5.6, .3, br, { y: 15.4, z: .5, tx: .15 }); B.box('d', .95, 3.8, .3, br, { y: 15.4, z: .8, tx: .15 }); }
  ];

  // The same gate at the way out on every floor, taller than any wall: pale stone, a pointed frame, a gold lantern
  function exitGate(B) {
    const st = [.40, .34, .25], hi = [.60, .52, .39], au = [1, .68, .24];
    B.at(EXIT_A - .01, 26.9);
    for (const s of [-1, 1]) {
      B.box('d', 2.5, 1.2, 2.5, st, { x: s * 3.5 }); B.box('d', 1.8, 13.4, 1.8, st, { x: s * 3.5, y: 1.2, tx: .8, tz: .8, hi, brick: 1 }); B.box('d', 2.2, .7, 2.2, hi, { x: s * 3.5, y: 14.4 });
      B.box('d', .95, 5.6, 1.2, st, { x: s * 3.5, y: 14.9, rz: s * .72, hi }); B.box('g', .16, 8.6, .1, au, { x: s * 3.5, y: 4.6, z: .96, rx: -.02, j: 0 });
    }
    B.box('d', 5.4, .9, 1.2, st, { y: 9.6, hi, under: 1 }); B.box('d', .1, 2.6, .1, [.12, .09, .05], { y: 15.8 });
    B.box('g', 1.7, 1.5, 1.7, au, { y: 14.2, tx: .06, tz: .06, ry: .78, j: 0 }); B.box('g', .1, 1.3, .1, au, { y: 12.9, tx: 17, tz: 17, ry: .78, j: 0 });
  }

  // Lines set into the floor: a sun, a snowflake, a break, a grate, a clock face. Thin and matt, so they never pass for a warning circle.
  function inlay(bi) {
    const P = [], C = [], quad = (a, b, c, d, col) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) C.push(...col); };
    const pol = (deg, r) => [Math.cos(deg * Math.PI / 180) * r, Math.sin(deg * Math.PI / 180) * r];
    const line = (p, q, w0, w1, col) => {                             // short steps: the floor follows the ground
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / 1.1)), nx = -(q[1] - p[1]) / L, nz = (q[0] - p[0]) / L;
      for (let i = 0; i < n; i++) { const e = (t, s) => { const w = (w0 + (w1 - w0) * t) / 2 * s; return [p[0] + (q[0] - p[0]) * t + nx * w, 0, p[1] + (q[1] - p[1]) * t + nz * w]; }; const a = i / n, b = (i + 1) / n; quad(e(a, 1), e(b, 1), e(b, -1), e(a, -1), col); }
    };
    const ring = (r, w, a0, a1, col) => { const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 3)); for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, f = (d, R) => { const q = pol(d, R); return [q[0], 0, q[1]]; }; quad(f(a, r - w / 2), f(b, r - w / 2), f(b, r + w / 2), f(a, r + w / 2), col); } };
    const c = [[.17, .075, .035], [.34, .72, .95], [.10, .055, .16], [.95, .30, .07], [.80, .56, .20]][bi];
    ring(5.2, .26, 0, 360, c);
    if (bi === 0) for (let i = 0; i < 24; i++) { const a = i * 15; line(pol(a, 13.2), pol(a, i % 2 ? 17.4 : 21.4), i % 2 ? .7 : 1.05, .05, c); }
    if (bi === 1) for (let i = 0; i < 6; i++) { const a = i * 60 + 30; line(pol(a, 7), pol(a, 21.5), .2, .2, c); for (const [r, l] of [[11, 3], [14.4, 4], [17.8, 2.6]]) for (const s of [-1, 1]) { const p = pol(a, r), d = pol(a + s * 55, l); line(p, [p[0] + d[0], p[1] + d[1]], .18, .1, c); } }
    if (bi === 2) for (let i = 0; i < 9; i++) { let a = i * 40 + 11, r = 6.4, p = pol(a, r); for (let k = 0; k < 5; k++) { a += (k % 2 ? 1 : -1) * (7 + (i * 5 + k * 3) % 6) / (1 + k * .35); r += 2.6 + ((i + k) % 3) * .5; const q = pol(a, r); line(p, q, .10 + k * .10, .20 + k * .10, c); if (k === 2) { const b = pol(a + (i % 2 ? 14 : -14), r + 3); line(q, b, .26, .04, c); } p = q; } ring(19.6 + (i % 3 - 1) * .45, .2, i * 40 + 4, i * 40 + 33, c); }
    if (bi === 3) { for (let i = 0; i < 60; i++) if (i % 5) { const a = i * 6; line(pol(a, 19.4), pol(a, 22.2), .34, .44, c); } for (const r of [18.9, 22.7]) ring(r, .14, 0, 360, [.10, .10, .12]); for (let i = 0; i < 8; i++) line(pol(i * 45 + 22.5, 12.6), pol(i * 45 + 67.5, 12.6), .18, .18, [.10, .10, .12]); }
    if (bi === 4) { ring(21.6, .16, 0, 360, c); ring(18.4, .1, 0, 360, c); for (let i = 0; i < 60; i++) line(pol(i * 6, i % 5 ? 20.7 : 18.6), pol(i * 6, 21.5), i % 5 ? .12 : .42, i % 5 ? .12 : .42, c); line(pol(214, 6), pol(214, 17), .5, .08, c); line(pol(331, 6), pol(331, 12.4), .8, .1, c); }
    // the way out: a short gold run of arrowheads toward the gate, the same on every floor
    for (const r of [13.4, 15.6, 17.8]) for (const s of [-1, 1]) line([0, -r - .55], [s * .85, -r + .35], .2, .2, [1, .70, .26]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
  }

  // everything one band needs, in small steps
  function* shellJob(bi, low) {
    const B = new Drum(9071 + bi * 77), out = {};
    yield* DRUMS[bi](B, low); yield;
    out.solid = B._geo(B.v, ['w', 'd']); yield; out.fade = B._geo(B.v, ['w'], out.solid); yield; out.glow = B._geo(B.gv, ['g']); yield;
    const G = new Drum(311 + bi); G.at(SIGN_A, 37); SIGNS[bi](G); yield; out.sign = G._geo(G.v, ['w', 'd']); out.signGlow = G._geo(G.gv, ['g']); yield;
    out.inlay = inlay(bi);
    return out;
  }

  const CSS = `
  #cr-dp-ban { position: fixed; left: 50%; top: 74px; transform: translateX(-50%); z-index: 46; pointer-events: none; padding: 6px 16px 7px; border-radius: 3px; text-align: center;
    background: linear-gradient(180deg, rgba(10,22,18,.9), rgba(6,10,10,.9)); border: 1px solid rgba(138,255,193,.35); border-top: 2px solid #8affc1; color: #dfffee;
    font: 700 12px 'Plus Jakarta Sans', Inter, sans-serif; letter-spacing: .12em; box-shadow: 0 8px 26px rgba(0,0,0,.55); white-space: nowrap; }
  #cr-dp-ban small { display: block; font: 600 10.5px 'Plus Jakarta Sans', sans-serif; letter-spacing: .06em; color: rgba(223,255,238,.72); margin-top: 2px; }
  body.touch-ui #cr-dp-ban { top: 44%; left: auto; right: calc(56px + env(safe-area-inset-right)); transform: none; max-width: 132px; white-space: normal; text-align: right; padding: 4px 9px 5px; font-size: 10px; letter-spacing: .06em; background: linear-gradient(180deg, rgba(10,22,18,.8), rgba(6,10,10,.8)); }
  body.touch-ui #cr-dp-ban .lg { display: none; }
  .cr-dp { display: flex; gap: 4px; margin-top: 6px; }
  .cr-dp .go { all: unset; flex: 1; cursor: pointer; text-align: center; padding: 6px 8px; border-radius: 3px; font: 700 11px 'Plus Jakarta Sans', sans-serif; letter-spacing: .06em;
    color: #dfffee; background: linear-gradient(180deg, rgba(30,70,52,.95), rgba(12,30,24,.95)); border: 1px solid rgba(138,255,193,.45); }
  .cr-dp .go.alt { flex: 0 0 auto; background: rgba(14,18,28,.9); border-color: rgba(138,255,193,.25); color: #a9e8c8; }
  .cr-dp .go.off { opacity: .45; cursor: default; }
  .cr-dp-sub { font-size: 10px; color: rgba(223,255,238,.62); margin-top: 3px; text-align: center; }
  .cr-dp-sub b { color: #8affc1; }
  #cr-dp-card { position:fixed; inset:0; z-index:4100; display:grid; place-items:center;
    background:radial-gradient(ellipse at center,#10202cee,#050910f2); }
  #cr-dp-card .dp-report { box-sizing:border-box; width:min(92vw,470px); max-height:92dvh; overflow:auto; padding: 18px 20px 16px; border-radius: 3px; text-align: center;
    background: radial-gradient(ellipse at 50% 0%, rgba(138,255,193,.16), transparent 60%), linear-gradient(170deg, rgba(10,22,18,.98), rgba(6,9,10,.99));
    border: 1px solid rgba(138,255,193,.35); border-top: 2px solid #8affc1; box-shadow: 0 24px 60px rgba(0,0,0,.78); color: #e2efe8; font: 500 12.5px/1.5 'Plus Jakarta Sans', Inter, sans-serif; }
  #cr-dp-card .k { font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .3em; color: #8affc1; }
  #cr-dp-card .h { font: 600 26px/1.15 'Cinzel', serif; color: #effff6; margin: 6px 0 8px; }
  #cr-dp-card b { color: #f3d478; }
  #cr-dp-card .dp-tally {display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:16px 0;padding:14px 0;border-block:1px solid #8affc13b;color:#b4cec8;font-size:11px}
  #cr-dp-card .dp-tally b {display:block;font:600 23px/1.45 Cinzel,serif;color:#fff3d6}
  #cr-dp-card button:is(:hover,:focus-visible), .cr-dp-inv button:is(:hover,:focus-visible) {filter:brightness(1.22);outline:1px solid #8affc1}
  #cr-dp-card .acts { display: flex; gap: 8px; justify-content: center; margin-top: 12px; flex-wrap: wrap; }
  #cr-dp-card button { all: unset; cursor: pointer; padding: 9px 18px; border-radius: 2px; border: 1px solid rgba(138,255,193,.6); background: linear-gradient(180deg,#1e4636,#0c1e18); color: #dfffee; font: 600 11.5px 'Cinzel', serif; letter-spacing: .14em; }
  #cr-dp-card button.alt { border-color: rgba(255,255,255,.2); background: rgba(255,255,255,.04); color: #c9d6cf; }
  .cr-dp-inv { position: fixed; left: 50%; top: 50%; transform: translate(-50%,-46%) scale(.96); opacity: 0; transition: opacity .3s, transform .3s; z-index: 4100; width: min(92vw, 400px); padding: 18px 20px 16px; border-radius: 3px; text-align: center;
    background: radial-gradient(ellipse at 50% 0%, rgba(138,255,193,.2), transparent 62%), linear-gradient(170deg, rgba(10,22,18,.98), rgba(6,9,10,.99));
    border: 1px solid rgba(138,255,193,.4); border-top: 2px solid #8affc1; box-shadow: 0 24px 60px rgba(0,0,0,.8), 0 0 40px rgba(138,255,193,.12); color: #e2efe8; font: 500 12.5px/1.5 'Plus Jakarta Sans', Inter, sans-serif; }
  .cr-dp-inv {box-sizing:border-box;max-height:92dvh;overflow:auto;box-shadow:0 22px 60px #000c,0 0 0 110vmax #060a10ba}
  body:has(> #cr-story-ending.on, > #cr-cine) #cr-dp-inv[data-automatic] { visibility: hidden; }
  .cr-dp-inv.on { opacity: 1; transform: translate(-50%,-50%) scale(1); }
  .cr-dp-inv .k { font: 700 10px 'Plus Jakarta Sans', sans-serif; letter-spacing: .3em; color: #8affc1; }
  .cr-dp-inv .big { font-size: 38px; line-height: 1; margin: 8px 0 2px; filter: drop-shadow(0 0 12px rgba(138,255,193,.6)); }
  .cr-dp-inv .h { font: 600 26px/1.15 'Cinzel', serif; color: #effff6; margin: 4px 0 8px; }
  .cr-dp-inv .s { color: rgba(226,239,232,.85); }
  .cr-dp-inv b { color: #f3d478; }
  .cr-dp-inv ul { list-style: none; margin: 10px auto 6px; padding: 0; text-align: left; display: inline-block; font-size: 12px; color: #cfe6da; }
  .cr-dp-inv li { margin: 3px 0; }
  .cr-dp-inv .acts { display: flex; gap: 8px; justify-content: center; margin-top: 12px; flex-wrap: wrap; }
  .cr-dp-inv button { all: unset; cursor: pointer; padding: 9px 16px; border-radius: 2px; border: 1px solid rgba(138,255,193,.6); background: linear-gradient(180deg,#1e4636,#0c1e18); color: #dfffee; font: 600 11.5px 'Cinzel', serif; letter-spacing: .12em; }
  .cr-dp-inv button.alt { border-color: rgba(255,255,255,.2); background: rgba(255,255,255,.04); color: #c9d6cf; }
  body.touch-ui .cr-dp-inv { padding: 14px 14px 12px; font-size: 11.5px; }
  body.touch-ui .cr-dp-inv .h { font-size: 21px; }
  body.touch-ui .cr-dp-inv ul { font-size: 11px; }
  .cr-dp .go.new { box-shadow: 0 0 0 1px rgba(138,255,193,.6), 0 0 14px rgba(138,255,193,.45); animation: crDpPulse 1.6s ease-in-out infinite; }
  .cr-dp .go .nw { margin-left: 6px; padding: 1px 5px; border-radius: 2px; background: #8affc1; color: #06140e; font-size: 9px; letter-spacing: .1em; }
  body.cr-in-depths #cr-climate { display: none !important; }
  @keyframes crDpPulse { 50% { box-shadow: 0 0 0 1px rgba(138,255,193,.9), 0 0 22px rgba(138,255,193,.7); } }
  `;
  function ensureCss() { if (document.getElementById('cr-dp-css')) return; const s = document.createElement('style'); s.id = 'cr-dp-css'; s.textContent = CSS; document.head.appendChild(s); }

  // camps never wake around the chamber (its props are cleared in world_core's LANDMARK_CLEARS)
  if (window.ChronoWorld && ChronoWorld.WorldGen && !ChronoWorld.WorldGen.prototype._dpCamps) {
    const cn = ChronoWorld.WorldGen.prototype.campsNear;
    ChronoWorld.WorldGen.prototype.campsNear = function (x, z, r) {
      const out = cn.apply(this, arguments);
      if (r < 20 || Math.hypot(x - CH.x, z - CH.z) > r + 70) return out;
      if (Math.hypot(x - CH.x, z - CH.z) < WALL_R + 8) return [];             // from inside the chamber: no camps wake at all
      return out.filter((c) => Math.hypot(c.x - CH.x, c.z - CH.z) > 64);
    };
    ChronoWorld.WorldGen.prototype._dpCamps = true;
  }

  const orig = {};
  ['getMobById', 'updateStoryTrackerUI', 'updateMMOWorld', 'respawnAtGraveyard', 'updateAutoHunt', 'currentMMOZone', 'resolveObstacleCollisions', 'updateFoliage', 'drawMinimap', 'onZoneEntered', 'climateTick', 'applyDayNight'].forEach((k) => { orig[k] = GP[k]; });

  Object.assign(GP, {
    dpState() {
      const S = this.mmoState; if (!S) return null;
      return S.depths || (S.depths = { best: 0, runs: 0, last: 0 });
    },
    dpUnlocked() { return !!(this.player && (this.player.level || 1) >= CAP); },
    // the checkpoint a new run can start from: the floor after the last boss floor cleared
    dpCheckpoint() { const D = this.dpState(); return D ? Math.floor((D.best || 0) / 5) * 5 + 1 : 1; },
    dpZone(F) {
      const wg = this.worldGen; if (!wg || !wg.zones) return null;
      const pool = ZONES.map((id) => wg.zones.find((z) => z.id === id)).filter(Boolean);
      if (!pool.length) return wg.zones[wg.zones.length - 1];
      return pool[Math.floor((F - 1) / 10) % pool.length];
    },
    dpSite() { return { x: CH.x, z: CH.z }; },

    // ---- starting and ending a run ----
    dpRequest(from) {
      const p = this.player, D = this.dpState();
      const say = (t) => { if (this.showLootToast) this.showLootToast(t); };
      if (!p || !D || p.dead || !this.isInWorld || this.cutsceneActive) return;
      if (!this.dpUnlocked()) { say(`🕳 The Rift Depths open at Level ${CAP}.`); return; }
      if (this._dp) { say('🕳 You are already in the Depths.'); return; }
      if (this._rift && this._rift.phase === 'wave') { say('🌀 Finish the open rift first.'); return; }
      if (this.remotePeers && this.remotePeers.size && !this.isRoomHost) { say("🕳 Only the realm's host can open the Rift Depths."); return; }
      if (performance.now() - (this._lastCombatTime || -1e9) < 4000) { say('🕳 Leave combat to enter the Depths.'); return; }
      const test = parseInt(QP.get('dpfloor') || '0', 10);
      const F = Math.max(1, test || from || 1);
      D.runs = (D.runs || 0) + 1;
      this._dp = { floor: F, start: F, phase: 'enter', ids: [], t: 0, kills: 0, loot: 0 };
      document.querySelectorAll('#cr-dp-card, #cr-dp-inv').forEach((x) => x.remove());
      if (this.closeModals) this.closeModals(true);
      if (this._ah && this._ah.on && this.ahRelease) this.ahRelease(true);
      this.dpChamber(true);
      this.dpGoFloor(true);
      if (this.addChatMessage) this.addChatMessage('Rift Depths', `🕳 ${esc(p.name || 'A hero')} descends into the Rift Depths from Floor ${F}.`, 'sys-boss');
      if (this.saveMMOState) this.saveMMOState();
    },

    // the next floor of the chamber: monsters from a new late-game zone every 10 floors
    dpGoFloor(first) {
      const R = this._dp; if (!R) return;
      const F = R.floor, z = this.dpZone(F);
      const site = this.dpSite();
      const bi = Math.floor((F - 1) / 10) % BANDS.length;
      const moved = first || R.band !== bi;
      R.zone = z && z.id; R.band = bi; R.site = site; R.phase = 'wait'; R.t = 0; R.ids = [];
      this.dpPortal(false);
      if (first) this.dpTeleport(ENTRY.x, ENTRY.z);
      this.dpBand(bi, isBossFloor(F));
      const band = BANDS[bi];
      const mi = modOf(F), mod = mi ? MODS[mi - 1] : null;
      if (this.epicCallout) this.epicCallout(isBossFloor(F) ? `FLOOR ${F} · DEPTH WARDEN` : `FLOOR ${F}`, '#8affc1');
      if (moved && this.showLootToast) this.showLootToast(`🕳 ${band}`);
      if (mod && this.addChatMessage) this.addChatMessage('Rift Depths', `${mod.icon} Floor ${F} modifier: ${mod.name}. ${mod.d}.`, 'sys-boss');
      if (this.epicFlash) this.epicFlash(0.35, 380, '#8affc1');
      if (this.audio && this.audio.playSpell) { try { if (!this.audio.playExpedition?.(first ? 'xp_gate' : 'xp_descend')) this.audio.playSpell('warp'); } catch (e) { /* audio */ } }
      if (_v && this.vfxShock) this.vfxShock(_v.set(site.x, 0, site.z), ARENA + 3, 4, 0x8affc1, 0xffffff, { r0: 1, dur: 0.9 });
      R.spawnAt = performance.now() + (first ? 1600 : 1100);
      this.updateStoryTrackerUI?.();
    },
    dpTeleport(x, z) {
      const p = this.player; if (!p) return;
      // Translate the camera spring with the player. Otherwise the first frames
      // after a long jump look across the unloaded space between the two maps.
      const origin = p.pos.clone();
      p.pos.set(x, 0, z);
      p.vy = 0; p.grounded = true; p.jumpTimer = 0; p.isJumping = false;
      if (this.resolveObstacleCollisions) this.resolveObstacleCollisions(p.pos, 0.6);
      if (this.camera && this._camBase) {
        const height = this.terrainVisualHeight?.(p.pos.x,p.pos.z) || 0;
        const delta = origin.sub(p.pos);
        delta.y += (this._camTerrY || 0) - height;
        this._camTerrY = height;
        this._camBase.sub(delta);
        this.camera.position.sub(delta);
        this._camVel?.set(0,0,0);
      }
      (this.aiAllies || []).forEach((al) => { if (al.offset) al.pos.copy(p.pos).add(al.offset); });
      if (this.spawnVFXFlipbook) this.spawnVFXFlipbook('vortex', p.pos, 4.0, 0.5, 0x8affc1);
      if (this.ensureNearbyOutposts) this.ensureNearbyOutposts(true);
      if (this.updatePropStreaming) this.updatePropStreaming(true);
      if (this.broadcastPlayerState) this.broadcastPlayerState(true);
    },
    dpSpawnFloor() {
      const R = this._dp; if (!R) return;
      const F = R.floor, mi = modOf(F), mod = mi ? MODS[mi - 1].id : '';
      const z = this.dpZone(F);
      const pool = (z && z.mobs && z.mobs.length ? z.mobs : [{ type: 'meadow_slime' }]).filter((m) => m && m.type);
      const rnd = () => pool[Math.floor(Math.random() * pool.length)].type;
      let n = Math.min(14, 7 + Math.floor(F / 4));
      if (mod === 'swarm') n = Math.round(n * 1.5);
      let elites = F >= 3 ? Math.min(4, 1 + Math.floor(F / 8)) : 0;
      if (mod === 'elite') elites = n;
      const ids = [];
      const mk = (e) => {
        const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * (ARENA - 6);
        const x = Math.round(R.site.x + Math.cos(a) * r), zz = Math.round(R.site.z + Math.sin(a) * r);
        this._addSerial = (this._addSerial || 0) + 1;
        ids.push(`dep~${rnd()}~${CAP}~${F}~${e}~${this._addSerial}~${x}~${zz}~${mi}`);
      };
      if (isBossFloor(F)) { mk(5); n = Math.max(4, Math.round(n * 0.5)); }
      for (let i = 0; i < n; i++) mk(i < elites ? 4 : 3);
      R.ids = ids; R.phase = 'fight';
      ids.forEach((id) => { const m = this.getMobById(id); if (m) m.aggroTimer = 30; });
      if (this.broadcastGameEvent) { try { this.broadcastGameEvent('dp_floor', { ids }); } catch (e) { /* solo */ } }
    },

    // a Depths monster, built from its id the same way on every client
    getMobById(id) {
      const mm = DEP_ID.exec(id || '');
      if (!mm) return orig.getMobById.apply(this, arguments);
      const ex = this.monsters.find((m) => m.id === id);
      if (ex) return ex;
      const type = mm[1], lv = +mm[2], F = +mm[3], e = +mm[4], serial = +mm[5], x = +mm[6], z = +mm[7], mi = +mm[8];
      const mod = mi ? MODS[mi - 1].id : '';
      if (!this.player || Math.hypot(this.player.pos.x - x, this.player.pos.z - z) > 220) return null;
      const base = this.addDisplayName ? this.addDisplayName(type) : type;
      const Fo = window.CR_FOES;
      let affixes = null, name = 'Depth ' + base;
      if (e >= 4 && Fo) {
        affixes = Fo.pickAffixes(serial, Math.min(F, 12), lv);
        name = (e === 5 ? '☠ ' : '★ ') + affixes.map((a) => Fo.AFFIX[a].tag).join(' ') + (e === 5 ? ' Depth Warden' : ' Depth ' + base);
      } else if (e === 5) name = '☠ Depth Warden';
      const m = this.createWorldMob(id, { type, name, level: lv, elite: e >= 4 }, x, z, null);
      if (!m) return m;
      m.isAdd = true; m.isDepth = true; m.depFloor = F; m.aggroTimer = 30;
      if (e === 5) m.isBoss = true;
      const k = Math.pow(HP_GROW, F) * (e === 5 ? 10 : e === 4 ? 1.6 : 1) * (mod === 'iron' ? 1.6 : 1);
      m.maxHp = Math.round(m.maxHp * k); m.hp = m.maxHp;
      m.dmg = Math.round(m.dmg * Math.pow(DMG_GROW, F) * (e === 5 ? 1.35 : 1) * (mod === 'fury' ? 1.3 : 1));
      if (mod === 'swift' && m.speed) m.speed *= 1.35;
      if (e === 5 && m.meshRoot) { m.meshRoot.scale.multiplyScalar(1.4); if (m.desiredHeight) m.desiredHeight *= 1.4; }
      if (affixes) {
        m.affixes = affixes;
        m.foe = { cd: 2 + Math.random() * 2, st: null, guardDownT: 0, wardT: 0, sparkT: 0, splits: 0, textT: 0 };
        if (affixes.includes('hasted')) m.speed *= 1.3;
        if (this.foeDress) this.foeDress(m);
      }
      if (this.vfxPillar && _v) this.vfxPillar(_v.set(x, 0, z), 6, 0.8, 0x8affc1, 0xffffff, Math.random() * 0.3);
      if (m.nameplateSprite && this.drawMobNameplate) this.drawMobNameplate(m);
      return m;
    },

    // the arena belongs to the Depths: open-world camp monsters inside it fade out (their camps respawn them later)
    dpClearArena() {
      const R = this._dp; if (!R || !R.site) return;
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i];
        if (!m || m.dead || m.isDepth || m.isBoss || m.worldBoss || m.isAdd || m.campId === undefined) continue;
        if (Math.hypot(m.pos.x - R.site.x, m.pos.z - R.site.z) > ARENA + 24) continue;
        if (this.vfxSparks && _v) this.vfxSparks(_v.set(m.pos.x, 1, m.pos.z), 8, { cols: [0x8affc1, 0xffffff], speed: [2, 5], life: [0.3, 0.6], grav: -2, width: 0.05 });
        try { if (this.onMobDied) this.onMobDied(m); } catch (e) { /* camp bookkeeping */ }
        this.removeMob(m, i);
      }
    },

    dpAlive() {
      const R = this._dp; if (!R) return 0;
      return R.ids.reduce((n, id) => { const m = this.monsters.find((o) => o.id === id); return n + (m && !m.dead ? 1 : 0); }, 0);
    },

    // a floor cleared: loot, a little health back, the portal down
    dpFloorClear() {
      const R = this._dp, p = this.player, D = this.dpState(); if (!R || !p || !D) return;
      const F = R.floor, mi = modOf(F), bounty = mi && MODS[mi - 1].id === 'bounty';
      R.phase = 'portal';
      const newBest = F > (D.best || 0);
      if (newBest) D.best = F;
      D.last = F;
      const L = CAP + Math.min(10, Math.floor(F / 10));
      const gold = Math.round((60 + F * 25) * (bounty ? 2 : 1));
      const drops = [];
      const roll = (min, leg) => {
        try {
          const it = this.generateItem({ ilvl: L, minRarity: min, rarity: leg ? 'legendary' : this.rollRarity(0.8 + Math.min(F, 60) * 0.35), cls: Math.random() < 0.7 ? p.classId : undefined });
          if (it) { this.spawnItemDrop(p.pos.clone(), it, 0, null); drops.push(it); }
        } catch (e) { /* loot tables not ready */ }
      };
      this.spawnItemDrop(p.pos.clone(), null, gold, null);
      roll(F >= 10 ? 'rare' : 'uncommon', false);
      if (bounty) roll('rare', false);
      const extra = [];
      if (isBossFloor(F)) {
        const legChance = Math.min(0.4, 0.08 + 0.01 * F);
        roll('epic', Math.random() < legChance); roll('epic', false); roll('rare', false);
        if (F >= 10 && this.chronoAdd) { const sh = 2 + Math.floor(F / 5); this.chronoAdd(sh); extra.push(`⌛ ${sh} Chrono Shards`); }
        if (F >= 20 && this.chronoItem && Math.random() < Math.min(0.15, 0.03 + (F - 20) * 0.004)) {
          const it = this.chronoItem(L);
          if (it) { this.spawnItemDrop(p.pos.clone(), it, 0, null); extra.push(`⌛ ${it.name}`); }
        }
        if (this.slowMo) this.slowMo(0.35, 0.7);
      }
      R.loot += drops.length; R.kills += R.ids.length;
      // a little health and aether back
      if (p.maxHp) p.hp = Math.min(p.maxHp, (p.hp || 0) + p.maxHp * 0.3);
      if (p.maxMp) p.mp = Math.min(p.maxMp, (p.mp || 0) + p.maxMp * 0.3);
      if (this.epicCallout) this.epicCallout(`FLOOR ${F} CLEARED`, '#8affc1');
      if (this.audio && this.audio.playLootChime) { try { if (!this.audio.playExpedition?.(isBossFloor(F) ? 'xp_checkpoint' : 'xp_clear')) this.audio.playLootChime(); } catch (e) { /* audio */ } }
      if (this.addChatMessage) this.addChatMessage('Rift Depths', `🕳 Floor ${F} cleared: +${gold} gold${drops.length ? `, ${drops.length} item${drops.length > 1 ? 's' : ''}` : ''}${extra.length ? ', ' + extra.join(', ') : ''}.${newBest ? ` New deepest: Floor ${F}!` : ''}${isBossFloor(F) ? ` Checkpoint: next runs can start at Floor ${F + 1}.` : ''} Step into the portal to go deeper.`, 'sys-loot');
      if (this.saveMMOState) this.saveMMOState();
      if (newBest && this.famePost) this.famePost().then(() => { this._fameAt = 0; }).catch(() => {});
      this.dpPortal(true);
      if (this.fortuneAdd) this.fortuneAdd(isBossFloor(F) ? 8 : 3);
    },
    dpDescend() {
      const R = this._dp; if (!R || R.phase !== 'portal') return;
      R.floor++;
      this.dpGoFloor(false);
    },
    // end of the run: fell, walked away, or chose to leave
    dpEnd(why) {
      const R = this._dp; if (!R) return;
      this._dp = null;
      this.dpPortal(false);
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i];
        if (m.isDepth) { if (!m.dead && this.vfxSparks && _v) this.vfxSparks(_v.set(m.pos.x, 1, m.pos.z), 10, { cols: [0x8affc1, 0xffffff], speed: [2, 6], life: [0.3, 0.7], grav: -2, width: 0.05 }); this.removeMob(m, i); }
      }
      const ban = document.getElementById('cr-dp-ban'); if (ban) ban.remove();
      const D = this.dpState(), cleared = R.phase === 'portal' ? R.floor : R.floor - 1;
      if (why === 'exit' && this.player && !this.player.dead) { this.dpTeleport(GATE_OUT.x, GATE_OUT.z); this.dpSkirt(false); }
      if (this.saveMMOState) this.saveMMOState();
      this.dpSummary(why, R, cleared, D);
      if (this.updateStoryTrackerUI) this.updateStoryTrackerUI();
    },
    dpSummary(why, R, cleared, D) {
      ensureCss();
      document.querySelectorAll('#cr-dp-card').forEach((x) => x.remove());
      const c = document.createElement('div'); c.id = 'cr-dp-card';
      const count = Math.max(0, cleared - R.start + 1);
      const head = why === 'fell' ? 'The Depths Claim You' : count ? 'Beyond the Veil' : 'Return to the Bastion';
      const cp = this.dpCheckpoint();
      c.innerHTML = `<section class="dp-report" role="dialog" aria-label="Rift Depths results">
        <div class="k">RIFT DEPTHS · RUN COMPLETE</div><div class="h">${head}</div>
        <div class="dp-tally">
          <span><b>${count}</b>Floors cleared</span>
          <span><b>+${(R.paragonXP || 0).toLocaleString()}</b>Paragon XP</span>
          <span><b>${this.paragonState().lv}</b>Paragon level</span>
        </div>
        <div>Deepest floor <b>${D?.best || 0}</b> · Next run starts at <b>floor ${cp}</b></div>
        <div class="acts">${this.paragonUnspent() > 0 ? '<button type="button" data-a="points">Spend points</button>' : ''}<button type="button" data-a="again">Descend again</button><button type="button" class="alt" data-a="close">Close</button></div>
      </section>`;
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation()));
      c.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        e.stopPropagation(); c.remove();
        if (b.dataset.a === 'points') this.openJourney?.('paragon');
        if (b.dataset.a === 'again') setTimeout(() => this.dpRequest(this.dpCheckpoint()), why === 'fell' ? 600 : 50);
      });
      document.body.appendChild(c);
      setTimeout(() => { if (c.isConnected) c.remove(); }, 20000);
    },

    // the portal down: a glowing ring standing in the middle of the arena
    dpPortal(show) {
      const R = this._dp;
      if (this._dpPortal) { this.scene.remove(this._dpPortal); this._dpPortal.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this._dpPortal = null; }
      if (!show || !R || !window.THREE) return;
      const g = new THREE.Group();
      g.position.set(R.site.x, 0, R.site.z);                                     // the ground's height is added on the graphics card; adding it here too hung the portal 18 m up, out of sight
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.3, 10, 56), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.95 }));
      ring.position.y = 3.0; g.add(ring);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.75, 8, 56), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.y = 3.0; g.add(halo);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.4, 40, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.y = 20; g.add(beam);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 44), new THREE.MeshBasicMaterial({ color: 0x2ad18a, transparent: true, opacity: 0.45, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      disc.position.y = 3.0; g.add(disc);
      const pad = new THREE.Mesh(new THREE.RingGeometry(1.6, 3.4, 44), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      pad.rotation.x = -Math.PI / 2; pad.position.y = 0.34; g.add(pad);
      g.userData = { ring, disc, pad, halo, beam };
      this.scene.add(g);
      this._dpPortal = g;
      if (this.vfxPillar && _v) this.vfxPillar(_v.set(R.site.x, 0, R.site.z), 16, 1.6, 0x8affc1, 0xffffff, 0);
    },

    dpTick(dt) {
      const R = this._dp, p = this.player; if (!R || !p) return;
      if (p.dead) { this.dpEnd('fell'); return; }
      if (!inCh(p.pos.x, p.pos.z, 8)) { this.dpEnd('left'); return; }
      if (R.phase !== 'enter' && Math.hypot(p.pos.x - EXIT.x, p.pos.z - EXIT.z) < 2.2) { this.dpEnd('exit'); return; }
      R.clrT = (R.clrT || 0) - dt;
      if (R.clrT <= 0) { R.clrT = 1.5; this.dpClearArena(); }
      if (R.phase === 'wait' && performance.now() >= (R.spawnAt || 0)) this.dpSpawnFloor();
      else if (R.phase === 'fight' && R.ids.length && this.dpAlive() === 0) this.dpFloorClear();
      else if (R.phase === 'portal') {
        const G = this._dpPortal;
        if (G) { const u = G.userData, t = performance.now() / 1000; G.rotation.y = Math.atan2(p.pos.x - R.site.x, p.pos.z - R.site.z); u.ring.rotation.z = t * 0.8; u.disc.material.opacity = 0.35 + 0.15 * Math.sin(t * 3); u.pad.rotation.z = -t * 0.5; u.halo.material.opacity = 0.16 + 0.1 * Math.sin(t * 2.4); u.beam.material.opacity = 0.12 + 0.06 * Math.sin(t * 1.7); }
        if (Math.hypot(p.pos.x - R.site.x, p.pos.z - R.site.z) < 3.2) this.dpDescend();
      }
      this.dpBanner();
    },
    dpBanner() {
      const R = this._dp; if (!R) return;
      ensureCss();
      let b = document.getElementById('cr-dp-ban');
      if (!b) { b = document.createElement('div'); b.id = 'cr-dp-ban'; document.body.appendChild(b); }
      const mi = modOf(R.floor), mod = mi ? MODS[mi - 1] : null;
      const alive = R.phase === 'fight' ? this.dpAlive() : 0;
      const line = R.phase === 'portal' ? 'Step into the portal to go deeper' : R.phase === 'wait' ? 'The floor stirs…' : `${alive} left${isBossFloor(R.floor) ? ' · Depth Warden' : ''}`;
      const key = `${R.floor}|${R.phase}|${alive}`;
      if (b._k === key) return; b._k = key;
      b.innerHTML = `🕳 <span class="lg">RIFT DEPTHS · </span>FLOOR ${R.floor}${mod ? ` · ${mod.icon} ${mod.name.toUpperCase()}` : ''}<small>${line}</small>`;
    },

    // ---- the place: the sealed chamber and the gate in the Bastion -------------------------------------
    // a small canvas texture (cached)
    dpTex(key, w, h, draw, rep) {
      const C = this._dpTexC || (this._dpTexC = {});
      if (C[key]) return C[key];
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      draw(cv.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(cv);
      if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
      t.anisotropy = 4;
      return (C[key] = t);
    },
    dpGlowTex() {
      return this.dpTex('glow', 128, 128, (g, w) => {
        const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.75)'); r.addColorStop(0.6, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r; g.fillRect(0, 0, w, w);
      });
    },
    dpSwirlTex(key, c1, c2) {
      return this.dpTex(key, 256, 256, (g, w) => {
        const r = g.createRadialGradient(w / 2, w / 2, 4, w / 2, w / 2, w / 2);
        r.addColorStop(0, '#ffffff'); r.addColorStop(0.18, c1); r.addColorStop(0.7, c2); r.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = r; g.fillRect(0, 0, w, w);
        g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
        for (let k = 0; k < 7; k++) {
          g.strokeStyle = k % 2 ? 'rgba(255,255,255,.35)' : c1; g.lineWidth = 3 + (k % 3) * 2;
          g.beginPath();
          for (let t = 0; t <= 1.001; t += 0.02) {
            const a = k / 7 * Math.PI * 2 + t * 4.2, rr = 8 + t * (w / 2 - 14);
            const x = w / 2 + Math.cos(a) * rr, y = w / 2 + Math.sin(a) * rr;
            if (t === 0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          g.stroke();
        }
      });
    },
    dpLabelTex(key, big, small, col) {
      return this.dpTex(key, 512, 128, (g, w) => {
        g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.95)'; g.shadowBlur = 10;
        g.font = '700 54px Cinzel, Georgia, serif'; g.fillStyle = col; g.fillText(big, w / 2, 62);
        g.font = '600 26px "Plus Jakarta Sans", Arial, sans-serif'; g.fillStyle = '#e8f3ee'; g.fillText(small, w / 2, 104);
      });
    },
    dpStoneMat(key, base, rep) {
      const tex = this.dpTex('st_' + key, 256, 256, (g, w, h) => {
        g.fillStyle = base; g.fillRect(0, 0, w, h);
        const rows = 6, bh = h / rows;
        for (let r = 0; r < rows; r++) {
          const off = (r % 2) * 32;
          for (let x = -64; x < w; x += 64) {
            const v = 18 + ((x * 7 + r * 13 + 640) % 17);
            g.fillStyle = `rgba(255,255,255,${v / 900})`; g.fillRect(x + off + 2, r * bh + 2, 60, bh - 4);
            g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + off + 2, r * bh + bh - 6, 60, 4);
          }
          g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, r * bh, w, 2);
          for (let x = -64; x < w; x += 64) g.fillRect(x + off, r * bh, 2, bh);
        }
      }, rep);
      return new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.92, metalness: 0.02 });
    },

    // the chamber: built when a hero comes near it (or enters), dropped when far away
    dpChamber(show) {
      if (!window.THREE || !this.scene) return null;
      if (!show) {
        if (this._dpCh) { this.scene.remove(this._dpCh); this._dpCh.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this._dpCh = null; this.dpShells(-1); }
        return null;
      }
      if (this._dpCh) return this._dpCh;
      const G = new THREE.Group(); G.position.set(CH.x, 0, CH.z); G.name = 'rift-depths';
      const CW = window.ChronoWorld;
      // floor: concentric flagstones, cracked, the old seal around the dais
      const floorTex = this.dpTex('floor', 1024, 1024, (g, w) => {
        const c = w / 2, R = w / 2;
        g.fillStyle = '#17141f'; g.fillRect(0, 0, w, w);
        const rr = CW && CW.mulberry32 ? CW.mulberry32(4411) : Math.random;
        const rings = [0, 0.17, 0.3, 0.43, 0.56, 0.7, 0.84, 1.0];
        for (let k = 0; k < rings.length - 1; k++) {
          const r0 = rings[k] * R, r1 = rings[k + 1] * R, n = Math.max(6, Math.round(6 + k * 7));
          for (let i = 0; i < n; i++) {
            const a0 = i / n * Math.PI * 2 + k * 0.21, a1 = (i + 1) / n * Math.PI * 2 + k * 0.21;
            const l = 30 + Math.floor(rr() * 20);
            g.fillStyle = `rgb(${l + 6},${l},${l + 14})`;
            g.beginPath(); g.arc(c, c, r1 - 3, a0 + 0.012, a1 - 0.012); g.arc(c, c, r0 + 3, a1 - 0.012, a0 + 0.012, true); g.closePath(); g.fill();
            g.fillStyle = 'rgba(255,255,255,.04)';
            g.beginPath(); g.arc(c, c, r1 - 3, a0 + 0.012, a1 - 0.012); g.arc(c, c, r1 - 9, a1 - 0.012, a0 + 0.012, true); g.closePath(); g.fill();
          }
        }
        g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.5;
        for (let i = 0; i < 26; i++) {
          let x = c + (rr() - 0.5) * w * 0.9, y = c + (rr() - 0.5) * w * 0.9;
          g.beginPath(); g.moveTo(x, y);
          for (let j = 0; j < 5; j++) { x += (rr() - 0.5) * 50; y += (rr() - 0.5) * 50; g.lineTo(x, y); }
          g.stroke();
        }
        g.strokeStyle = 'rgba(138,255,193,.16)'; g.lineWidth = 3;
        for (let i = 0; i < 12; i++) {
          const a = i / 12 * Math.PI * 2;
          g.beginPath(); g.moveTo(c + Math.cos(a) * R * 0.2, c + Math.sin(a) * R * 0.2); g.lineTo(c + Math.cos(a) * R * 0.66, c + Math.sin(a) * R * 0.66); g.stroke();
        }
      });
      const floor = new THREE.Mesh(new THREE.RingGeometry(0.4, WALL_R + 0.8, 72, 22), new THREE.MeshStandardMaterial({ map: floorTex, color: 0x5e5870, roughness: 0.95, metalness: 0.02 }));
      floor.rotation.x = -Math.PI / 2; floor.position.y = 0.14; floor.receiveShadow = true; G.add(floor);
      const dais = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.7, 0.22, 48, 1), this.dpStoneMat('dais', '#2c2737', [6, 1]));
      dais.position.y = 0.12; dais.receiveShadow = true; G.add(dais);
      // the band's own shell: one mesh for the stone, one for what glows, one for the lines in the floor (see DRUMS)
      const wallMap = this.dpStoneMat('wall', '#2e2a39', [2, 2]).map;
      const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: wallMap, roughness: 0.9, metalness: 0.02 });
      solidMat.color.setRGB(5.4, 5.8, 4.4);                                      // cancels the texture's own dark violet: the colours in LOOKS are what is seen
      if (window.CR_MATTER) window.CR_MATTER.depths(solidMat, floor.material, dais.material, CH, WALL_R);
      // stones between the camera and the hero thin out (the camera sits outside the walls)
      const fadeMat = solidMat.clone(); fadeMat.transparent = true; fadeMat.opacity = 0.12; fadeMat.color.multiplyScalar(0.35); fadeMat.depthWrite = false;
      if (this.patchOccluderMaterial) this.patchOccluderMaterial(solidMat);
      const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
      const signMat = glowMat.clone();                                           // brighter: it has sixty metres of haze to get through
      const inlayMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
      const parts = {}, none = new THREE.BufferGeometry(); none.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
      [['solid', solidMat], ['fade', fadeMat], ['glow', glowMat], ['sign', solidMat], ['signGlow', signMat], ['inlay', inlayMat]].forEach(([k, m]) => {
        const o = parts[k] = new THREE.Mesh(none, m); o.name = 'depths-' + k; o.frustumCulled = false; o.visible = false; G.add(o);
      });
      parts.solid.receiveShadow = parts.fade.receiveShadow = true; parts.inlay.position.y = 0.26;
      // what never changes: braziers, the exit arch and the tall gate above it
      const F = new Drum(77), iron = [.05, .045, .06], fAt = []; F.is = new Map([[iron, 1]]);
      for (let i = 0; i < 9; i++) {
        const a = 110 + i * 40; if (nearDeg(a, EXIT_A) < 5) continue;           // none in front of the exit
        F.at(a, WALL_R - 0.9); F.post('d', 8, 0.2, 0.14, 2.1, iron); F.post('d', 10, 0.28, 0.62, 0.5, iron, { y: 2.05, hi: [.11, .10, .12] });
        const q = a * Math.PI / 180; fAt.push([Math.cos(q) * (WALL_R - 0.9), Math.sin(q) * (WALL_R - 0.9), a]);
      }
      const ex = EXIT.x - CH.x, ez = EXIT.z - CH.z;
      F.at(EXIT_A, -ez + 1.2);
      [-2.5, 2.5].forEach((x) => F.box('d', 1.2, 6.4, 1.2, [.34, .29, .21], { x, brick: 1 })); F.box('d', 6.6, 1.1, 1.5, [.40, .34, .25], { y: 6.35, under: 1 });
      const gate = new Drum(78); exitGate(gate);
      [['base', solidMat, F._geo(F.v, ['w', 'd'])], ['tower', solidMat, gate._geo(gate.v, ['w', 'd'])], ['lantern', glowMat, gate._geo(gate.gv, ['g'])]].forEach(([k, m, g]) => {
        const o = parts[k] = new THREE.Mesh(g, m); o.name = 'depths-' + k; o.frustumCulled = false; G.add(o);
      });
      parts.base.receiveShadow = true;
      // the braziers' flames: one mesh of upright cards that turn to the camera
      const glow = this.dpGlowTex();
      const flameMat = new THREE.MeshBasicMaterial({ map: glow, color: 0xffa348, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const fg = new THREE.BufferGeometry(), fi = [], fu = [];
      fAt.forEach((_, i) => { const k = i * 4; fi.push(k, k + 1, k + 2, k, k + 2, k + 3); fu.push(0, 0, 1, 0, 1, 1, 0, 1); });
      fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(fAt.length * 12), 3).setUsage(THREE.DynamicDrawUsage)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); fg.setIndex(fi);
      const flames = new THREE.Mesh(fg, flameMat); flames.frustumCulled = false; flames.name = 'depths-flames'; G.add(flames);
      const exitPortal = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 5.6), new THREE.MeshBasicMaterial({ map: this.dpSwirlTex('swirlGold', '#ffd27a', 'rgba(120,70,200,.75)'), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      exitPortal.position.set(ex, 3.0, ez - 1.0); G.add(exitPortal);
      const exitPad = new THREE.Mesh(new THREE.RingGeometry(1.1, 2.1, 40, 1), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      exitPad.rotation.x = -Math.PI / 2; exitPad.position.set(ex, 0.28, ez); G.add(exitPad);
      const exitLbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dpLabelTex('lblExit', 'EXIT', 'back to the Bastion', '#ffd27a'), transparent: true, depthWrite: false, depthTest: false }));
      // the ground's height is added to meshes on the graphics card but not to sprites
      exitLbl.position.set(ex, 8.6 + (this.terrainVisualHeight ? this.terrainVisualHeight(EXIT.x, EXIT.z) || 0 : 0), ez - 1.0); exitLbl.scale.set(6, 1.5, 1); exitLbl.renderOrder = 5; G.add(exitLbl);
      // darkness on the ground beyond the walls (only while the local hero is inside); at ground level so
      // it never comes between the camera and the hero, even when the camera swings outside the walls
      const skirt = new THREE.Mesh(new THREE.RingGeometry(WALL_R + 1.2, WALL_R + 150, 96, 30), new THREE.MeshBasicMaterial({ color: 0x06050b, side: THREE.DoubleSide }));
      skirt.rotation.x = -Math.PI / 2; skirt.position.y = 0.7; skirt.visible = false; G.add(skirt);
      G.userData = { parts, inlayMat, flameMat, flames, fAt, floor, dais, exitPortal, exitPad, skirt, lift: 0, off: -1 };
      this.scene.add(G);
      this._dpCh = G;
      if (this._dp) this.dpBand(this._dp.band || 0, isBossFloor(this._dp.floor)); else this.dpBand(0, false);
      return G;
    },
    // the arc between the camera and the hero: its walls thin out, everything above and beyond it is left out
    dpCutaway(on) {
      const G = this._dpCh, cam = this.camera; if (!G) return;
      let cut = -1, ang = 0, far = true;
      if (on && cam) { const cx = cam.position.x - CH.x, cz = cam.position.z - CH.z; const d = Math.hypot(cx, cz); far = d > WALL_R + 5; if (d >= WALL_R - 2) { ang = (Math.atan2(cz, cx) * 180 / Math.PI + 360) % 360; cut = Math.floor((ang - 60) / 10 + SECT) % SECT; } }
      const u = G.userData, P = u.parts; if (!u.set) return; P.fade.visible = cut >= 0 && far;                   // with the lens inside the wall its stones would cover the picture
      if (u.off === cut) return; u.off = cut;
      const n = 13, all = cut < 0;                                              // 13 slices, 65 degrees to each side
      for (const g of [P.solid.geometry, P.glow.geometry]) arc(g, all ? 0 : cut + n, all ? SECT : SECT - n);
      if (!all) arc(P.fade.geometry, cut, n);
      P.tower.visible = P.lantern.visible = all || nearDeg(ang, EXIT_A) > 68;
      u.signOn = all || nearDeg(ang, SIGN_A) > 84;
    },
    dpLow() { return !!(this.gfxQuality === 'low' || this._ultraLow || document.body.classList.contains('touch-ui') || QP.get('fx') === 'low'); },
    // finished shells by band; only the one shown and the next one are kept
    dpShells(keep, next) {
      const C = this._dpSh || (this._dpSh = {});
      for (const k in C) if (+k !== keep && +k !== next) { const o = C[k].out; if (o) for (const g in o) o[g].dispose(); delete C[k]; }
      return C;
    },
    // build a band's shell: all of it now, or for `ms` milliseconds of this frame. Uploads are steps of their own.
    dpShellStep(bi, ms) {
      const C = this._dpSh || (this._dpSh = {});
      const S = C[bi] || (C[bi] = { job: shellJob(bi, this.dpLow()), up: null });
      const end = performance.now() + (ms || 1e9);
      while (!S.out && performance.now() < end) { const r = S.job.next(); if (r.done) { S.out = r.value; S.job = null; S.up = ms ? Object.values(r.value) : null; if (ms) return S; } }
      if (S.up && S.up.length && ms && this.renderer && this.renderer.stageGeometry) { const g = S.up.shift(); try { this.renderer.stageGeometry({ geometry: g }); } catch (e) { S.up = null; } }
      return S;
    },
    // show a band: swap the geometry, tint the floor. The materials stay, so nothing has to be compiled.
    dpBand(bi, boss) {
      const G = this._dpCh; if (!G) return;
      const u = G.userData, L = LOOKS[bi], P = u.parts;
      u.boss = !!boss; u.want = bi;
      if (u.band === bi) return;
      const S = this.dpShellStep(bi, this._dp ? 0 : 1.5);                       // walking past outside: in steps, nobody is in there to see it
      if (!S.out) return;
      const first = u.band == null; u.band = bi; u.set = true; u.off = -2; u.bandAt = performance.now();
      for (const k of ['solid', 'fade', 'glow', 'sign', 'signGlow', 'inlay']) { P[k].geometry = S.out[k]; P[k].visible = k !== 'fade'; }
      u.floor.material.color.setRGB(L.floor[0], L.floor[1], L.floor[2]); u.dais.material.color.setRGB(L.dais[0], L.dais[1], L.dais[2]);
      u.skirt.material.color.setHex(L.skirt); u.flameMat.color.setHex(L.flame);
      if (window.CR_MATTER) window.CR_MATTER.depthsBand(bi, L.flame);
      u.lift = first && boss ? 1 : 0;
      this.dpShells(bi, (bi + 1) % LOOKS.length);
      this.dpCutaway(true);
    },
    // every frame near the chamber: flames, the Warden's sign, and the next band built ahead a millisecond at a time
    dpLive(dt, t) {
      const G = this._dpCh, u = G.userData, P = u.parts, p = this.player.pos;
      if (u.band !== u.want) { this.dpBand(u.want, u.boss); if (u.band == null) return; }
      u.inlayMat.opacity = 0.5 + 0.06 * Math.sin(t * 1.4);
      u.lift += ((u.boss ? 1 : 0) - u.lift) * Math.min(1, dt * 1.1);
      const e = u.lift * u.lift * (3 - 2 * u.lift), seen = u.signOn !== false;
      P.sign.visible = seen; P.sign.position.y = P.signGlow.position.y = -(u.band === 3 ? 17 : 13) * (1 - e); P.signGlow.visible = seen && u.lift > 0.06; P.signGlow.material.color.setScalar(2.4 * e);
      const c = this.camera.position, A = u.flames.geometry.attributes.position, a = A.array, big = 1 + 0.45 * u.lift;
      const cut = u.off >= 0 ? (u.off + 6.5) * 10 : null;
      u.fAt.forEach((f, i) => {
        const k = cut != null && nearDeg(f[2], cut) < 62 ? 0 : (1 + 0.14 * Math.sin(t * 9 + i * 1.7) + 0.06 * Math.sin(t * 23 + i)) * big;
        const dx = c.x - CH.x - f[0], dz = c.z - CH.z - f[1], d = Math.hypot(dx, dz) || 1, rx = dz / d * 0.85 * k, rz = -dx / d * 0.85 * k, y0 = 2.0, y1 = 2.0 + 2.6 * k;
        a.set([f[0] - rx, y0, f[1] - rz, f[0] + rx, y0, f[1] + rz, f[0] + rx, y1, f[1] + rz, f[0] - rx, y1, f[1] - rz], i * 12);
      });
      A.needsUpdate = true;
      if (this._dp && performance.now() - u.bandAt > 3500) { const nx = (u.band + 1) % LOOKS.length, S = this._dpSh[nx]; if (!S || !S.out || (S.up && S.up.length)) this.dpShellStep(nx, 1.2); }
    },
    dpSkirt(on) { const G = this._dpCh; if (G && G.userData.skirt.visible !== on) G.userData.skirt.visible = on; },

    // the Depths Gate east of the Bastion's walls
    dpGateBuild() {
      if (this._dpGate || !window.THREE || !this.scene) return;
      const G = new THREE.Group(); G.position.set(GATE.x, 0, GATE.z); G.name = 'rift-depths-gate';
      const stone = this.dpStoneMat('gate', '#3a3546', [1, 2]);
      const dark = new THREE.MeshStandardMaterial({ color: 0x1d1a25, roughness: 0.9 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 4.1, 0.3, 40), stone); base.position.y = 0.15; base.receiveShadow = true; G.add(base);
      const steps = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.0, 0.14, 40), dark); steps.position.y = 0.07; G.add(steps);
      [-2.5, 2.5].forEach((dz) => {
        const pl = new THREE.Mesh(new THREE.BoxGeometry(1.15, 6.6, 1.15), stone); pl.position.set(0, 3.4, dz); pl.castShadow = true; G.add(pl);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 1.5), dark); cap.position.set(0, 6.85, dz); G.add(cap);
      });
      const lin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 6.6), dark); lin.position.set(0, 7.4, 0); lin.castShadow = true; G.add(lin);
      const key = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), new THREE.MeshStandardMaterial({ color: 0x8affc1, emissive: 0x2ad18a, emissiveIntensity: 1.5, roughness: 0.3 }));
      key.position.set(0, 8.6, 0); G.add(key);
      const swirl = this.dpSwirlTex('swirlTeal', '#8affc1', 'rgba(20,90,80,.8)');
      swirl.center.set(0.5, 0.5);
      const portal = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 6.0), new THREE.MeshBasicMaterial({ map: swirl, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      portal.position.set(0, 3.35, 0); portal.rotation.y = Math.PI / 2; G.add(portal);
      const pad = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.6, 44, 1), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      pad.rotation.x = -Math.PI / 2; pad.position.y = 0.33; G.add(pad);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.9, 70, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x8affc1, transparent: true, opacity: 0.13, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.y = 35; G.add(beam);
      const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dpLabelTex('lblGate', 'RIFT DEPTHS', 'Endless dungeon · Level 50', '#8affc1'), transparent: true, depthWrite: false, depthTest: false }));
      lbl.position.set(0, 10.6, 0); lbl.scale.set(7.6, 1.9, 1); lbl.renderOrder = 5; G.add(lbl);
      G.userData = { portal, pad, beam, key, lbl };
      this.scene.add(G);
      this._dpGate = G;
    },

    // walking into the gate: the entry card (Level 50) or a word about the seal
    dpGateTick() {
      const p = this.player, G = this._dpGate; if (!p || !G) return;
      const u = G.userData, t = performance.now() / 1000, L50 = this.dpUnlocked();
      u.portal.material.map.rotation = -t * 0.9;
      u.portal.material.opacity = L50 ? 0.78 + 0.12 * Math.sin(t * 2.2) : 0.32;
      u.pad.rotation.z = t * 0.6; u.key.rotation.y = t * 1.2; u.key.position.y = 8.6 + Math.sin(t * 1.6) * 0.2;
      u.beam.visible = L50; u.beam.material.opacity = 0.1 + 0.05 * Math.sin(t * 1.3);
      const d = Math.hypot(p.pos.x - GATE.x, p.pos.z - GATE.z);
      if (d > 4.2) { this._dpGateArm = true; return; }
      if (d > 2.0 || !this._dpGateArm || this._dp || p.dead) return;
      this._dpGateArm = false;
      if (!L50) { if (this.showLootToast) this.showLootToast(`🕳 The Rift Depths are sealed until Level ${CAP} (you are ${p.level || 1}).`); return; }
      if (this._ah && this._ah.on) return;                                    // Auto-Hunt walking past
      this.dpEntryCard('gate');
    },
    // where to start; also the Level 50 invitation
    dpEntryCard(why) {
      ensureCss();
      document.querySelectorAll('#cr-dp-card, #cr-dp-inv').forEach((x) => x.remove());
      const D = this.dpState() || {}, cp = this.dpCheckpoint();
      const inv = why === 'invite' || why === 'unlock';
      const c = document.createElement('div'); c.id = 'cr-dp-inv'; c.className = 'cr-dp-inv';
      if(inv)c.dataset.automatic='1';
      c.innerHTML = `<div class="k">${inv ? 'LEVEL 50 · UNLOCKED' : 'ENDLESS DUNGEON'}</div>
        <div class="h">Rift Depths</div>
        <div class="s">Every kill earns Paragon XP. Each new Paragon level gives you a point to spend in Journey. There’s no level limit.</div>
        <ul><li>Every floor · Gold and gear</li><li>Every fifth floor · Defeat the Warden to save a checkpoint</li><li>Wardens drop Chrono Shards from floor 10 and can drop Chrono gear from floor 20.</li></ul>
        <div class="s">No timer. Use the exit arch to leave with your spoils.</div>
        ${D.best ? `<div class="s">Deepest so far: <b>Floor ${D.best}</b></div>` : ''}
        <div class="acts"><button type="button" data-a="go">${cp > 1 ? `Descend · Floor ${cp}` : 'Enter the Depths'}</button>${cp > 1 ? '<button type="button" class="alt" data-a="f1">Floor 1</button>' : ''}${inv && !this.dpNearGate() ? '<button type="button" class="alt" data-a="gate">Show me the gate</button>' : ''}<button type="button" class="alt" data-a="close">${inv ? 'Later' : 'Not now'}</button></div>`;
      ['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => c.addEventListener(ev, (e) => e.stopPropagation()));
      c.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        e.stopPropagation(); c.remove();
        const a = b.dataset.a;
        if (a === 'go') this.dpRequest(cp); else if (a === 'f1') this.dpRequest(1);
        else if (a === 'gate') this.dpToGate();
      });
      document.body.appendChild(c);
      requestAnimationFrame(() => c.classList.add('on'));
      if (this.audio && this.audio.playUI) { try { this.audio.playUI('open'); } catch (e) { /* audio */ } }
    },
    dpNearGate() { const p = this.player; return !!p && Math.hypot(p.pos.x - GATE.x, p.pos.z - GATE.z) < 30; },
    dpToGate() {
      const p = this.player; if (!p || p.dead || this._dp) return;
      if (performance.now() - (this._lastCombatTime || -1e9) < 4000) { if (this.showLootToast) this.showLootToast('🕳 Leave combat first.'); return; }
      this.dpTeleport(GATE_OUT.x - 3, GATE_OUT.z);
      if (this.showLootToast) this.showLootToast('🕳 The Depths Gate: walk into it to descend.');
    },
    // the Level 50 invitation: on reaching 50, and once a day until the first run
    dpInvite(why) {
      if (!this.dpUnlocked() || this._dp) return false;
      try { localStorage.setItem('cr_dp_inv', new Date().toDateString()); } catch (e) { /* storage blocked */ }
      this._dpInvDone = true;
      this.dpEntryCard(why === 'unlock' ? 'unlock' : 'invite');
      if (this.addChatMessage) this.addChatMessage('Lyra', '🕳 Something stirs beneath Ashenvale: the Rift Depths are open to you. Their gate stands just east of the Bastion walls.', 'sys-boss');
      if (this.spawnVFXFlipbook && this.player) this.spawnVFXFlipbook('eldenring', this.player.pos, 4.5, 0.7, 0x8affc1);
      return true;
    },
    dpInviteTick(dt) {
      if (this.mmoState?.endingPending || performance.now()<this._cineHandoffUntil) return false;
      const D = this.dpState(), p = this.player; if (!D || !p || this._dpInvDone || !this.dpUnlocked() || (D.runs || 0) > 0) return;
      this._dpInvT = (this._dpInvT || 0) + dt;
      if (this._dpInvT < 25) return;
      let day = null; try { day = localStorage.getItem('cr_dp_inv'); } catch (e) { day = 'x'; }
      if (day === new Date().toDateString()) { this._dpInvDone = true; return; }
      if (this.cutsceneActive || this.isAnyModalOpen || this._op || p.dead) return;
      if (document.querySelector('.cr-eng-card, #cr-daily.on, #cr-lvl-card, #cr-wb-card, #cr-asc, #cr-wtp.on, #cr-unlock.on, #cr-away.on, #cr-ahoffer.on, #cr-bye, #cr-dp-card, #cr-dp-inv')) return;
      if (performance.now() - (this._lastCombatTime || -1e9) < 6000) return;
      this.dpInvite('invite');
    },

    // every frame: build what's near, animate it, keep the chamber sealed
    dpWorldTick(dt) {
      const p = this.player; if (!p) return;
      if (Math.hypot(p.pos.x, p.pos.z) < 160) { this.dpGateBuild(); this.dpGateTick(); }
      const dCh = Math.hypot(p.pos.x - CH.x, p.pos.z - CH.z);
      if (dCh < 170 || this._dp) this.dpChamber(true); else if (dCh > 240 && this._dpCh) this.dpChamber(false);
      const G = this._dpCh;
      if (G) {
        const u = G.userData, t = performance.now() / 1000;
        this.dpLive(dt, t);
        u.exitPortal.material.opacity = 0.7 + 0.15 * Math.sin(t * 2.0); u.exitPad.rotation.z = -t * 0.5;
        this.dpSkirt(dCh < WALL_R + 1.5);
        this.dpCutaway(dCh < WALL_R + 6);
      }
      // nobody stays in the chamber without a run (a saved position, a stray teleport): out to the gate
      if (!this._dp && dCh < WALL_R + 0.5 && !p.dead && !this.cutsceneActive) {
        this._dpOutT = (this._dpOutT || 0) + dt;
        if (this._dpOutT > 0.8) { this._dpOutT = 0; this.dpTeleport(GATE_OUT.x, GATE_OUT.z); if (this.showLootToast) this.showLootToast('🕳 The Depths seal behind you.'); }
      } else this._dpOutT = 0;
    },

    // inside the chamber: its own name and a dark sky
    currentMMOZone() {
      const z = orig.currentMMOZone.apply(this, arguments);
      const p = this.player;
      if (!z || !p || !inCh(p.pos.x, p.pos.z, 4)) return z;
      if (!this._dpZone || this._dpZone._base !== z) this._dpZone = Object.assign(Object.create(z), { name: 'The Rift Depths', icon: '🕳', _base: z });
      this._dpZone.sky = SKYS[(this._dp && this._dp.band) || 0];
      return this._dpZone;
    },
    // entering the chamber is not entering the Citadel: no region banner, story beats or climate
    onZoneEntered(zone, inTown) {
      const p = this.player;
      if (!inTown && p && inCh(p.pos.x, p.pos.z, 4)) {
        const t = document.getElementById('hud-zone-title'); if (t) t.textContent = '🕳 THE RIFT DEPTHS';
        const l = document.getElementById('hud-zone-level'); if (l) l.textContent = 'Endless dungeon';
        return undefined;
      }
      return orig.onZoneEntered ? orig.onZoneEntered.apply(this, arguments) : undefined;
    },
    climateTick(dt) {
      const p = this.player, inside = !!(p && inCh(p.pos.x, p.pos.z, 4));
      document.body.classList.toggle('cr-in-depths', inside);
      if (inside) { ensureCss(); this._climateSlow = 0; this._climateWeak = 0; this._climateVuln = 0; if (this._climate) this._climate.zone = null; return undefined; }
      return orig.climateTick ? orig.climateTick.apply(this, arguments) : undefined;
    },
    // the Depths have their own air at any hour: the band's sky, haze and light, so its monsters always stand clear
    applyDayNight(dt) {
      const r = orig.applyDayNight ? orig.applyDayNight.apply(this, arguments) : undefined;
      const p = this.player, U = this.skyUniforms;
      if (!p || !U || !this._dp || !inCh(p.pos.x, p.pos.z, 4) || this.cutsceneActive) { this._dpMood = null; return r; }
      const C = this._dpC || (this._dpC = new THREE.Color()), L = LOOKS[this._dp.band || 0], first = !this._dpMood;
      const M = this._dpMood || (this._dpMood = { h: new THREE.Color(), z: new THREE.Color(), f: new THREE.Color(), key: new THREE.Color(), up: new THREE.Color(), down: new THREE.Color(), sun: 0, fill: 0, d: 0 });
      const k = first ? 1 : 1 - Math.exp(-(dt || 0.016) * 2.2);
      M.h.lerp(C.setHex(L.horizon), k); M.z.lerp(C.setHex(L.zenith), k); M.f.lerp(C.setHex(L.haze), k); M.key.lerp(C.setHex(L.key), k); M.up.lerp(C.setHex(L.up), k); M.down.lerp(C.setHex(L.down), k);
      M.sun += (L.sun - M.sun) * k; M.fill += (L.fill - M.fill) * k; M.d += (L.density - M.d) * k;
      U.uHorizonColor.value.copy(M.h); U.uZenithColor.value.copy(M.z); U.uFogColor.value.copy(M.f); this.scene.fog.color.copy(M.f); this.scene.fog.density = M.d;
      U.uNebulaColor.value.copy(M.h).multiplyScalar(1.3); U.uDay.value *= 0.4;
      this.sunLight.color.copy(M.key); this.sunLight.intensity = M.sun; this.hemiLight.color.copy(M.up); this.hemiLight.groundColor.copy(M.down); this.hemiLight.intensity = M.fill;
      const ex = 1.05; if (this.finalPass) this.finalPass.uniforms.uExposure.value = ex; this.renderer.toneMappingExposure = ex;
      return r;
    },
    // the chamber's walls and the gate's pillars are solid
    resolveObstacleCollisions(pos, entityRadius) {
      const r = orig.resolveObstacleCollisions.apply(this, arguments);
      const er = entityRadius == null ? 0.55 : entityRadius;
      const dx = pos.x - CH.x, dz = pos.z - CH.z, d = Math.hypot(dx, dz);
      if (d > WALL_R - 3 && d < WALL_R + 5) {
        const inner = WALL_R - 0.5 - er, outer = WALL_R + 2.4 + er, mid = WALL_R + 0.9;
        let to = 0;
        if (d > inner && d <= mid) to = inner; else if (d > mid && d < outer) to = outer;
        if (to) { const k = to / (d || 1); pos.x = CH.x + dx * k; pos.z = CH.z + dz * k; }
      }
      if (Math.abs(pos.x - GATE.x) < 4 && Math.abs(pos.z - GATE.z) < 5) {
        [-2.5, 2.5].forEach((oz) => {
          const oz2 = GATE.z + oz, ddx = pos.x - GATE.x, ddz = pos.z - oz2, dd = Math.hypot(ddx, ddz), m = 0.85 + er;
          if (dd < m) { const k = m / (dd || 0.001); pos.x = GATE.x + ddx * k; pos.z = oz2 + ddz * k; }
        });
      }
      return r;
    },
    // no grass through the chamber's floor
    updateFoliage(dt) {
      const r = orig.updateFoliage ? orig.updateFoliage.apply(this, arguments) : undefined;
      const p = this.player, U = this.grassU;
      if (p && U && U.uClearSite && Math.hypot(p.pos.x - CH.x, p.pos.z - CH.z) < 140) U.uClearSite.value.set(CH.x, CH.z, WALL_R + 2.5, WALL_R + 5);
      return r;
    },
    // the gate on the minimap (pinned to the edge for Level 50s near the Bastion while it's out of view)
    drawMinimap(ctx) {
      const r = orig.drawMinimap.apply(this, arguments);
      try {
        const p = this.player; if (!p || !ctx) return r;
        const sc = 70 / 110;
        const mark = (wx, wz, pin, col) => {
          let dx = (wx - p.pos.x) * sc, dz = (wz - p.pos.z) * sc;
          const d = Math.hypot(dx, dz);
          if (d > 60) { if (!pin) return; dx *= 60 / d; dz *= 60 / d; }
          const x = 70 + dx, y = 70 + dz;
          ctx.save();
          ctx.beginPath(); ctx.arc(x, y, 6.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(6,20,16,.92)'; ctx.fill();
          ctx.lineWidth = 1.8; ctx.strokeStyle = col; ctx.stroke();
          ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
          ctx.restore();
        };
        mark(GATE.x, GATE.z, this.dpUnlocked() && !this._dp && Math.hypot(p.pos.x, p.pos.z) < 700, '#8affc1');
        if (this._dp) mark(EXIT.x, EXIT.z, false, '#ffd27a');
      } catch (e) { /* cosmetic */ }
      return r;
    },

    // the quest tracker: under the Rift Trial button
    updateStoryTrackerUI() {
      const r = orig.updateStoryTrackerUI.apply(this, arguments);
      try {
        const box = document.querySelector('#story-tracker-body .cr-bounty');
        const D = this.dpState();
        if (!box || !D || !this.player || this._op || (this.player.level || 1) < 30) return r;
        ensureCss();
        const wrap = document.createElement('div');
        if (this.mmoState.endingPending || (!this._dp && this.mmoState.endingChoice && this.dpUnlocked())) return r;
        if (!this.dpUnlocked()) {
          wrap.innerHTML = `<div class="cr-dp"><button class="go off">Rift Depths open at Level ${CAP}</button></div>`;
        } else if (this._dp) {
          wrap.innerHTML = `<div class="cr-dp"><button class="go" data-dp="leave">Leave the Depths (Floor ${this._dp.floor})</button></div>`;
        } else {
          const cp = this.dpCheckpoint();
          const nw = !(D.runs > 0);
          wrap.innerHTML = `<div class="cr-dp"><button class="go${nw ? ' new' : ''}" data-dp="${cp}">${nw ? 'Enter the Rift Depths' : `Rift Depths — Floor ${cp}`}${nw ? '<span class="nw">NEW</span>' : ''}</button>${cp > 1 ? '<button class="go alt" data-dp="1" title="Start from Floor 1">F1</button>' : ''}</div>` +
            `<div class="cr-dp-sub">${D.best ? `Deepest <b>Floor ${D.best}</b> · ` : ''}${nw ? 'endless dungeon · gate east of the Bastion' : 'Paragon XP · checkpoint every 5'}</div>`;
        }
        wrap.addEventListener('click', (e) => {
          const b = e.target.closest('[data-dp]'); if (!b) return;
          e.stopPropagation();
          if (b.dataset.dp === 'leave') this.dpEnd('exit'); else this.dpRequest(+b.dataset.dp);
        });
        if (this._dp) box.prepend(wrap); else box.appendChild(wrap);
      } catch (e) { /* cosmetic */ }
      return r;
    },

    // Auto-Hunt in the Depths: fights the floor, waits between floors, then steps through the portal itself
    updateAutoHunt(dt) {
      const R = this._dp, H = this._ah, p = this.player;
      if (!R || !H || !H.on || !p || p.dead || H.pause > 0 || this._joyActive) return orig.updateAutoHunt ? orig.updateAutoHunt.apply(this, arguments) : undefined;
      const d = Math.hypot(p.pos.x - R.site.x, p.pos.z - R.site.z);
      // never toward quest objectives from inside the Depths: back to the arena, into the portal, or wait
      if (R.phase === 'fight' && d < ARENA + 6) return orig.updateAutoHunt ? orig.updateAutoHunt.apply(this, arguments) : undefined;
      if (this._autoRun && this.stopAutoRun) this.stopAutoRun();
      if (R.phase === 'wait') { if (d > 4 && this.ahSteer) this.ahSteer(R.site.x, R.site.z, dt); else if (this.ahRelease) this.ahRelease(true); return; }
      if (this.ahSteer) this.ahSteer(R.site.x, R.site.z, dt);
    },

    // falling in the Depths ends the run (the respawn moves the hero away before the next tick sees it)
    respawnAtGraveyard() {
      if (this._dp) { try { this.dpEnd('fell'); } catch (e) { this._dp = null; } }
      return orig.respawnAtGraveyard ? orig.respawnAtGraveyard.apply(this, arguments) : undefined;
    },

    updateMMOWorld(dt) {
      const r = orig.updateMMOWorld.apply(this, arguments);
      if (!this.isInWorld) return r;
      try {
        this.dpWorldTick(dt || 0.016);
        if (this._dp) this.dpTick(dt || 0.016); else this.dpInviteTick(dt || 0.016);
      } catch (e) { if (!this._dpErr) { this._dpErr = true; console.warn('[depths]', e); } }
      return r;
    }
  });
})();
