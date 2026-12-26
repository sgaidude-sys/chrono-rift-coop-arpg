// node tools/ruin_lods.cjs pieces.json out.bin
// Lighter versions of the sculpted scenery (public/assets/models/props/ruins*.glb) for the middle distance, the far
// distance and the shadow pass. Only triangle lists are written: they reuse the piece's own vertices, so nothing else loads.
// pieces.json = { name: { p: positions, n: normals (xyzw bytes), c: aCo (xyzw bytes), i: indices } } as the game holds them.
// File, little endian: u16 count of pieces; per piece: u8 name length, name, u16 vertices, u32 original indices, then per level u16 error (mm),
// u32 indices; after all headers every list, zigzag deltas, low bytes then high bytes (they pack far better than raw numbers).
const fs = require('fs'), [, , src, out] = process.argv, P = JSON.parse(fs.readFileSync(src));
const KEEP = /^(column|fallen|saguaro|ribs|mesa|ice|rift|mono|obsid|grave)/, SHARE = [.26, .075];

function simplify(m, targets) {
  // weld by position; corners remember which of the original vertices they used
  const N = m.p.length / 3, id = new Int32Array(N), map = new Map(), V = [], same = [];
  for (let i = 0; i < N; i++) { const k = m.p[i * 3] + ',' + m.p[i * 3 + 1] + ',' + m.p[i * 3 + 2]; let w = map.get(k); if (w === undefined) { map.set(k, w = V.length); V.push([m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]]); same.push([]); } id[i] = w; same[w].push(i); }
  const F = [], C = [], VF = V.map(() => new Set()), Q = V.map(() => new Float64Array(10)), col = same.map((s) => [0, 1, 2].map((k) => s.reduce((a, i) => a + m.c[i * 4 + k], 0) / s.length / 255));
  for (let t = 0; t < m.i.length; t += 3) { const c = [m.i[t], m.i[t + 1], m.i[t + 2]], f = c.map((i) => id[i]); if (f[0] === f[1] || f[1] === f[2] || f[0] === f[2]) continue; const n = F.length; F.push(f); C.push(c); f.forEach((v) => VF[v].add(n)); }
  const nor = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x); return l ? [x[0] / l, x[1] / l, x[2] / l, l / 2] : [0, 0, 0, 0]; };
  const plane = (q, n, d, w) => { const a = [n[0], n[1], n[2], d]; let k = 0; for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) q[k++] += a[i] * a[j] * w; };
  const edge = new Map();
  F.forEach((f, t) => { const n = nor(V[f[0]], V[f[1]], V[f[2]]), d = -(n[0] * V[f[0]][0] + n[1] * V[f[0]][1] + n[2] * V[f[0]][2]); f.forEach((v) => plane(Q[v], n, d, n[3])); for (let e = 0; e < 3; e++) { const a = f[e], b = f[(e + 1) % 3], k = a < b ? a * 1e5 + b : b * 1e5 + a; const g = edge.get(k); if (g) g.push(t); else edge.set(k, [t]); } });
  for (const [k, ts] of edge) if (ts.length === 1) { const a = Math.floor(k / 1e5), b = k % 1e5, f = F[ts[0]], n = nor(V[f[0]], V[f[1]], V[f[2]]), e = [V[b][0] - V[a][0], V[b][1] - V[a][1], V[b][2] - V[a][2]], x = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]], l = Math.hypot(...x) || 1, u = x.map((q) => q / l), d = -(u[0] * V[a][0] + u[1] * V[a][1] + u[2] * V[a][2]), w = (e[0] ** 2 + e[1] ** 2 + e[2] ** 2) * 2; plane(Q[a], u, d, w); plane(Q[b], u, d, w); }
  const err = (q, p) => { const [x, y, z] = p; return q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9]; };
  const ver = new Int32Array(V.length), H = [], push = (h) => { let i = H.length; H.push(h); while (i) { const j = (i - 1) >> 1; if (H[j][0] <= H[i][0]) break; [H[i], H[j]] = [H[j], H[i]]; i = j; } }, pop = () => { const r = H[0], l = H.pop(); if (H.length) { H[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[i], H[c]] = [H[c], H[i]]; i = c; } } return r; };
  // moving a onto b: how far the surface moves, and how much the painted light and the material change across that area
  const cost = (a, b) => { const q = Q[a].map((v, i) => v + Q[b][i]); let area = 0; for (const t of VF[a]) area += nor(...F[t].map((v) => V[v]))[3]; const dc = (col[a][0] - col[b][0]) ** 2 * .3 + (col[a][1] - col[b][1]) ** 2 * .15 + (col[a][2] - col[b][2]) ** 2 * 3, L = (V[a][0] - V[b][0]) ** 2 + (V[a][1] - V[b][1]) ** 2 + (V[a][2] - V[b][2]) ** 2; return Math.max(0, err(q, V[b])) + area * dc * .012 * size + area * L * 1e-4; };
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; V.forEach((v) => v.forEach((x, k) => { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); })); const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const add = (a, b) => { push([cost(a, b), a, b, ver[a], ver[b]]); push([cost(b, a), b, a, ver[b], ver[a]]); };
  for (const k of edge.keys()) add(Math.floor(k / 1e5), k % 1e5);
  let live = F.length; const res = [], dead = new Uint8Array(F.length);
  for (const T of targets) {
    const want = Math.round(m.i.length / 3 * T);
    while (live > want && H.length) {
      const [c, a, b, va, vb] = pop(); if (ver[a] !== va || ver[b] !== vb) continue;
      let bad = false; for (const t of VF[a]) { const f = F[t]; if (f.includes(b)) continue; const n0 = nor(...f.map((v) => V[v])), n1 = nor(...f.map((v) => V[v === a ? b : v])); if (n1[3] < 1e-9 || n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < .25) { bad = true; break; } } if (bad) continue;
      for (const t of [...VF[a]]) { const f = F[t]; if (f.includes(b)) { dead[t] = 1; live--; f.forEach((v) => VF[v].delete(t)); continue; }
        const j = f.indexOf(a), o = C[t][j], n = [m.n[o * 4], m.n[o * 4 + 1], m.n[o * 4 + 2]]; f[j] = b; let best = -1e9; for (const i of same[b]) { const d = n[0] * m.n[i * 4] + n[1] * m.n[i * 4 + 1] + n[2] * m.n[i * 4 + 2] - Math.abs(m.c[o * 4 + 2] - m.c[i * 4 + 2]) * 40; if (d > best) { best = d; C[t][j] = i; } } VF[b].add(t); }
      for (let i = 0; i < 10; i++) Q[b][i] += Q[a][i]; VF[a].clear(); ver[a]++; ver[b]++;
      const nb = new Set(); for (const t of VF[b]) for (const v of F[t]) if (v !== b) nb.add(v); for (const v of nb) add(v, b);
    }
    const I = []; C.forEach((c, t) => { if (!dead[t]) I.push(...c); });
    // how far the lighter surface strays from the real one: every original corner to the nearest kept triangle, 95th percentile
    const tri = []; F.forEach((f, t) => { if (!dead[t]) tri.push(f.map((v) => V[v])); }); const ds = []; for (let v = 0; v < V.length; v += 7) { let d = 1e9; for (const t of tri) d = Math.min(d, ptri(V[v], t)); ds.push(Math.sqrt(d)); } ds.sort((a, b) => a - b);
    res.push({ I, e: ds[Math.floor(ds.length * .95)] });
  }
  return { res, size };
}
function ptri(p, [a, b, c]) { const s = (x, y) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]], d = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], ab = s(b, a), ac = s(c, a), ap = s(p, a), d1 = d(ab, ap), d2 = d(ac, ap), at = (u, v) => { const q = [ap[0] - ab[0] * u - ac[0] * v, ap[1] - ab[1] * u - ac[1] * v, ap[2] - ab[2] * u - ac[2] * v]; return d(q, q); }; if (d1 <= 0 && d2 <= 0) return at(0, 0); const bp = s(p, b), d3 = d(ab, bp), d4 = d(ac, bp); if (d3 >= 0 && d4 <= d3) return at(1, 0); const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0); const cp = s(p, c), d5 = d(ab, cp), d6 = d(ac, cp); if (d6 >= 0 && d5 <= d6) return at(0, 1); const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6)); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return at(1 - w, w); } const n = 1 / (va + vb + vc); return at(vb * n, vc * n); }

const names = Object.keys(P).filter((k) => KEEP.test(k)), head = [], lists = [], u16 = (v) => head.push(v & 255, v >> 8 & 255), u32 = (v) => { u16(v & 65535); u16(v >>> 16); }; u16(names.length);
for (const k of names) { const r = simplify(P[k], SHARE); head.push(k.length, ...Buffer.from(k)); u16(P[k].p.length / 3); u32(P[k].i.length); for (const l of r.res) { u16(Math.round(l.e * 1000)); u32(l.I.length); let a = 0; for (const v of l.I) { let d = v - a; a = v; d = d << 1 ^ d >> 31; lists.push(d & 0x1ffff); } } console.log(k.padEnd(10), 'size', r.size.toFixed(1), 'full', P[k].i.length / 3, r.res.map((l) => l.I.length / 3 + ' tris, ' + (l.e * 100).toFixed(1) + ' cm').join(' | ')); }
if (lists.some((v) => v > 65535)) throw Error('delta too large');
const B = Buffer.concat([Buffer.from(head), Buffer.from(lists.map((v) => v & 255)), Buffer.from(lists.map((v) => v >> 8))]); fs.writeFileSync(out, B); console.log(B.length, 'bytes, gzip', require('zlib').gzipSync(B).length);
