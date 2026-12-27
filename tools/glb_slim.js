/* Packs the vertex data of every .glb in a build folder (never the sources):
 *   skin weights  float32 x4 -> uint8 x4      normals  float32 x3 -> int16 x3 (+pad)
 *   spare layers  TEXCOORD_1.., COLOR_1.. that no material asks for: left out (three.js r128 never reads them)
 *   uvs in 0..1   float32 x2 -> uint16 x2     positions, bones, clips, images: untouched
 * Uses KHR_mesh_quantization, which the r128 GLTFLoader reads natively.
 *   const { slimFolder } = require('./glb_slim.js'); slimFolder(dir)
 */
const fs = require('fs'), path = require('path');
const pad4 = (n) => (n + 3) & ~3;
function slim(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) return null;
  const jl = buf.readUInt32LE(12), J = JSON.parse(buf.slice(20, 20 + jl).toString('utf8')), bin = buf.slice(28 + jl, 28 + jl + buf.readUInt32LE(20 + jl));
  const A = J.accessors || [], BV = J.bufferViews || []; if (!J.meshes || (J.buffers || []).length !== 1) return null;
  if (BV.some((b) => b.extensions) || A.some((a) => a.sparse)) return null;
  const job = new Map(), keep = new Set(), spare = new Set();
  if (!/"occlusionTexture"|"texCoord":[1-9]/.test(JSON.stringify(J.materials || []))) {
    const kept = new Set();
    for (const m of J.meshes) for (const p of m.primitives) if (!p.extensions) for (const [k, i] of Object.entries(p.attributes)) if (/^(TEXCOORD|COLOR)_[1-9]$/.test(k)) { spare.add(i); delete p.attributes[k]; }
    for (const m of J.meshes) for (const p of m.primitives) { kept.add(p.indices); for (const i of Object.values(p.attributes)) kept.add(i); }
    for (const i of kept) spare.delete(i);
    for (const i of spare) { delete A[i].bufferView; delete A[i].byteOffset; }
  }
  for (const m of J.meshes) for (const p of m.primitives) {
    if (p.extensions) return null;
    for (const [k, i] of Object.entries(p.attributes)) {
      const a = A[i], want = a.componentType === 5126 && a.bufferView !== undefined && !p.targets && (k === 'WEIGHTS_0' ? 'w' : k === 'NORMAL' ? 'n' : k === 'TEXCOORD_0' ? 't' : ''); if (!want) keep.add(i); else if (job.has(i) && job.get(i) !== want) keep.add(i); else job.set(i, want);
    }
    for (const t of p.targets || []) for (const i of Object.values(t)) keep.add(i);
  }
  for (const i of keep) job.delete(i);
  const made = new Map();
  for (const [i, kind] of job) {
    const a = A[i], b = BV[a.bufferView], n = kind === 'w' ? 4 : kind === 'n' ? 3 : 2, st = b.byteStride || n * 4, o = (b.byteOffset || 0) + (a.byteOffset || 0), at = (v, c) => bin.readFloatLE(o + v * st + c * 4);
    if (kind === 't') { let ok = true; for (let v = 0; v < a.count && ok; v++) for (let c = 0; c < 2; c++) { const x = at(v, c); if (!(x >= -1e-6 && x <= 1 + 1e-6)) ok = false; } if (!ok) continue; }
    const size = kind === 'n' ? 8 : 4, D = Buffer.alloc(a.count * size);
    for (let v = 0; v < a.count; v++) {
      if (kind === 'w') { const w = [0, 1, 2, 3].map((c) => Math.max(0, at(v, c))), s = w[0] + w[1] + w[2] + w[3] || 1, q = w.map((x) => Math.round(x / s * 255)); let big = 0; for (let c = 1; c < 4; c++) if (q[c] > q[big]) big = c; q[big] += 255 - (q[0] + q[1] + q[2] + q[3]); q.forEach((x, c) => D.writeUInt8(x, v * 4 + c)); }
      else if (kind === 'n') { const x = [at(v, 0), at(v, 1), at(v, 2)], l = Math.hypot(x[0], x[1], x[2]) || 1; x.forEach((q, c) => D.writeInt16LE(Math.round(Math.max(-1, Math.min(1, q / l)) * 32767), v * 8 + c * 2)); }
      else for (let c = 0; c < 2; c++) D.writeUInt16LE(Math.round(Math.max(0, Math.min(1, at(v, c))) * 65535), v * 4 + c * 2);
    }
    made.set(i, { D, stride: size, ct: kind === 'w' ? 5121 : kind === 'n' ? 5122 : 5123 });
  }
  if (!made.size && !spare.size) return null;
  const used = new Set(); A.forEach((a, i) => { if (!made.has(i) && a.bufferView !== undefined) used.add(a.bufferView); }); (J.images || []).forEach((im) => im.bufferView !== undefined && used.add(im.bufferView));
  const nb = [], out = [], map = new Map(); let off = 0; const push = (data, meta) => { nb.push(Object.assign({}, meta, { buffer: 0, byteOffset: off, byteLength: data.length })); out.push(data); const g = pad4(data.length) - data.length; if (g) out.push(Buffer.alloc(g)); off += pad4(data.length); return nb.length - 1; };
  BV.forEach((b, i) => { if (used.has(i)) map.set(i, push(bin.slice(b.byteOffset || 0, (b.byteOffset || 0) + b.byteLength), Object.assign({}, b.byteStride && { byteStride: b.byteStride }, b.target && { target: b.target }, b.name && { name: b.name }))); });
  A.forEach((a, i) => { const m = made.get(i); if (m) { a.bufferView = push(m.D, { byteStride: m.stride, target: 34962 }); delete a.byteOffset; delete a.min; delete a.max; a.componentType = m.ct; a.normalized = true; } else if (a.bufferView !== undefined) a.bufferView = map.get(a.bufferView); });
  (J.images || []).forEach((im) => { if (im.bufferView !== undefined) im.bufferView = map.get(im.bufferView); });
  if (made.size) J.asset.extras = Object.assign({}, J.asset.extras, { crSlim: 1 });            // index.html: the loader turns these back into floats
  J.bufferViews = nb; J.buffers[0].byteLength = off; if (made.size) for (const k of ['extensionsUsed', 'extensionsRequired']) J[k] = [...new Set([...(J[k] || []), 'KHR_mesh_quantization'])];
  let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 32)]); const h = Buffer.alloc(20), h2 = Buffer.alloc(8);
  h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + off, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4e4f534a, 16); h2.writeUInt32LE(off, 0); h2.writeUInt32LE(0x004e4942, 4);
  const R = Buffer.concat([h, js, h2, ...out]); return R.length < buf.length ? R : null;
}
function slimFolder(dir) {
  let n = 0, was = 0, now = 0;
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name.endsWith('.glb')) { const b = fs.readFileSync(f), r = slim(b); if (r) { fs.writeFileSync(f, r); n++; was += b.length; now += r.length; } } } })(dir);
  console.log(`models packed: ${n} files, ${(was / 1048576).toFixed(1)} -> ${(now / 1048576).toFixed(1)} MB`);
}
module.exports = { slim, slimFolder };
