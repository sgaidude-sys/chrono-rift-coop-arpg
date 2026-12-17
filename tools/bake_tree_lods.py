"""Bake desktop distant tree indices from the shipped GLBs. Run with Python + NumPy.

Reuses the high-resolution vertex streams, including UVs, wind and card normals.
No mesh simplifier or texture upload is needed in the game.
"""
from pathlib import Path
import json
import struct

import numpy as np


ENV = Path(__file__).resolve().parents[1] / 'public/assets/models/env'


def read(file):
    b = file.read_bytes()
    n = struct.unpack_from('<I', b, 12)[0]
    d = json.loads(b[20:20+n])
    p = d['meshes'][0]['primitives'][0]

    def get(a, dtype, width):
        t = d['accessors'][a]
        v = d['bufferViews'][t['bufferView']]
        assert not v.get('byteStride') and t['componentType'] == (5126 if width == 3 else 5123)
        offset = 28+n + v.get('byteOffset', 0) + t.get('byteOffset', 0)
        return np.frombuffer(b, dtype, t['count']*width, offset=offset).reshape(-1, 3)

    return get(p['attributes']['POSITION'], '<f4', 3), get(p['indices'], '<u2', 1)


def reduce_wood(pos, triangles, budget):
    # Weld split normals for topology only. Collapse short edges towards the
    # endpoint with least squared distance to the surrounding face planes.
    xyz, source, inv = np.unique(pos.round(5), axis=0, return_index=True, return_inverse=True)
    xyz = xyz.astype(float)
    faces = inv.ravel()[triangles]
    a, b, c = xyz[faces].transpose(1, 0, 2)
    normal = np.cross(b-a, c-a)
    normal /= np.maximum(1e-10, np.linalg.norm(normal, axis=1)[:, None])
    planes = np.column_stack((normal, -(normal*a).sum(axis=1)))
    quad = np.zeros((len(xyz), 4, 4))
    for col in faces.T:
        np.add.at(quad, col, planes[:, :, None] * planes[:, None, :])
    points = np.column_stack((xyz, np.ones(len(xyz))))
    while len(faces) > budget:
        edges = np.vstack((faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]))
        i, j = np.unique(np.sort(edges, axis=1), axis=0).T
        q = quad[i] + quad[j]
        left = np.einsum('ij,ijk,ik->i', points[i], q, points[i])
        right = np.einsum('ij,ijk,ik->i', points[j], q, points[j])
        cost = np.minimum(left, right) + .08*((xyz[i]-xyz[j])**2).sum(axis=1)
        # Only collapse disjoint pairs per round, then recompute edge costs.
        used = set()
        remap = np.arange(len(xyz))
        for k in cost.argsort(kind='stable'):
            u, v = i[k], j[k]
            if u in used or v in used:
                continue
            if left[k] < right[k]:
                u, v = v, u
            remap[u] = v
            quad[v] += quad[u]
            used.update((u, v))
            if len(used) >= len(faces) - budget:
                break
        faces = remap[faces]
        faces = faces[(faces != np.roll(faces, 1, axis=1)).all(axis=1)]
    return source[faces]


def bake(name, first_card, budget):
    pos, tri = read(ENV / f'real_{name}.glb')
    wood = tri[tri.max(axis=1) < first_card]
    cards = tri[len(wood):].reshape(-1, 2, 3)
    assert len(pos) == first_card + len(cards)*4
    assert np.all((cards - first_card)//4 == np.arange(len(cards))[:, None, None])
    if name == 'pine':
        # Keep complete needle sprays distributed across the crown. The
        # renderer broadens these selected cards slightly to retain coverage.
        cards = cards[::3]
    indices = np.vstack((reduce_wood(pos[:first_card], wood, budget), cards.reshape(-1, 3)))
    print(name, len(tri), '->', len(indices), 'triangles')
    return struct.pack('<4H', len(pos), tri.size, first_card, indices.size) + indices.astype('<u2').tobytes()


if __name__ == '__main__':
    trees = bake('maple', 9800, 1150) + bake('pine', 1313, 520)
    (ENV / 'tree_lods.bin').write_bytes(trees)
