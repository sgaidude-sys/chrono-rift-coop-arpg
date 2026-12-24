"""Shrinks a texture-free prop GLB: positions to 16-bit steps of 1/2048 m, normals and vertex colours to bytes.

    python tools/glb_pack.py in.glb out.glb        (mmo_ruins.js turns the positions back into metres)
"""
import json, struct, sys
import numpy as np
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); B = b[28 + n:]
T = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; C = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def get(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); c = C[a['type']]; d = np.dtype(T[a['componentType']]); q = np.frombuffer(B, d, a['count'] * c, o).reshape(-1, c)
    return q.astype(float) / np.iinfo(d).max if a.get('normalized') else q
out = b''; A = []; V = []
def put(q, ct, ty, norm=False, target=34962, **k):
    global out
    out += b'\0' * (-len(out) % 4); r = q.astype(T[ct]); s = r.itemsize * (r.shape[1] if r.ndim > 1 else 1); d = r.tobytes(); v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(d), 'target': target}
    if target == 34962: v['byteStride'] = s
    V.append(v); a = {'bufferView': len(V) - 1, 'componentType': ct, 'count': len(r), 'type': ty, **k}
    if norm: a['normalized'] = True
    A.append(a); out += d; return len(A) - 1
for m in J['meshes']:
    for p in m['primitives']:
        a = p['attributes']; P = np.round(get(a['POSITION']) * 2048); assert np.abs(P).max() < 32767; N = np.round(get(a['NORMAL']) * 127); c = np.round(get(a['COLOR_0'])[:, :3] * 255); I = get(p['indices']); z = np.zeros((len(P), 1))
        p['attributes'] = {'POSITION': put(np.hstack([P, z]), 5122, 'VEC3', min=P.min(0).tolist(), max=P.max(0).tolist()), 'NORMAL': put(np.hstack([N, z]), 5120, 'VEC3', True), 'COLOR_0': put(np.hstack([c, z + 255]), 5121, 'VEC4', True)}
        p['indices'] = put(I, 5123 if len(P) < 65536 else 5125, 'SCALAR', target=34963)
J['accessors'] = A; J['bufferViews'] = V; J['buffers'] = [{'byteLength': len(out)}]; J['extensionsUsed'] = J['extensionsRequired'] = ['KHR_mesh_quantization']
j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); out += b'\0' * (-len(out) % 4)
open(sys.argv[2], 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(out)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(out), 0x004E4942) + out); print(len(b), '->', 28 + len(j) + len(out))
