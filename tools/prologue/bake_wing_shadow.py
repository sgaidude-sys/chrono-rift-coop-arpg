"""Run with blender -b --factory-startup -P tools/prologue/bake_wing_shadow.py.

Bake a looping coverage map from Ignaroth's evaluated Fly rig. No renderer,
external images or GPU required. Atlas rows run toward game +Z (Blender -Y).
"""
from pathlib import Path
import struct
import zlib

import bpy
import numpy as np

ASSETS = Path(__file__).resolve().parents[2] / 'public' / 'assets'
SIZE, AA = 192, 3
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ASSETS / 'models/bosses/giants/ignaroth.glb'))
scene = bpy.context.scene
obj = max((o for o in scene.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
anim = next(o for o in scene.objects if o.type == 'ARMATURE').animation_data
anim.use_nla = False


def pose(frame):
    scene.frame_set(int(frame), subframe=frame % 1)
    ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    xyz = np.empty(len(ev.data.vertices) * 3, dtype=np.float32)
    ev.data.vertices.foreach_get('co', xyz)
    mat = np.array(ev.matrix_world)
    return xyz.reshape(-1, 3) @ mat[:3, :3].T + mat[:3, 3]


def coverage(points, faces):
    # Horizontal scan conversion at 3x resolution, then a soft penumbra.
    n = SIZE * AA
    buf = np.zeros((n, n), dtype=np.float32)
    xy = points[faces] * n - 0.5
    x, y = xy[:, :, 0], xy[:, :, 1]
    dx, dy = np.roll(x, -1, axis=1) - x, np.roll(y, -1, axis=1) - y
    slope = np.divide(dx, dy, out=np.zeros_like(dx), where=dy != 0)
    low, high = y.min(1), y.max(1)
    for row in range(n):
        active = (low <= row) & (row < high)
        side = y[active] <= row
        edge = side != np.roll(side, -1, axis=1)
        spans = (x[active] + (row - y[active]) * slope[active])[edge].reshape(-1, 2)
        spans = np.clip(np.ceil(spans), 0, n).astype(int)
        for l, r in spans:
            buf[row, min(l, r):max(l, r)] = 1
    tile = buf.reshape(SIZE, AA, SIZE, AA).mean(axis=(1, 3))
    for _ in range(3):
        for axis in (0, 1):
            tile = (np.roll(tile, 1, axis) + 2 * tile + np.roll(tile, -1, axis)) / 4
    return np.rint(tile * 255).astype('uint8')


anim.action = bpy.data.actions['Idle']
idle = pose(scene.render.fps * 0.2)
height = np.ptp(idle[:, 2])
centre = (idle.max(0) + idle.min(0)) / 2
anim.action = bpy.data.actions['Fly']
faces = np.array([t.vertices[:] for t in obj.data.loop_triangles])
atlas = np.zeros((4 * SIZE, 4 * SIZE), dtype='uint8')
for i in range(16):
    xyz = pose(anim.action.frame_range[1] * i / 16)
    uv = (xyz - centre)[:, :2] * [1, -1] / (2.5 * height) + 0.5
    if uv.min() < 0.02 or uv.max() > 0.98:
        raise ValueError(f'Wing clipped at frame {i}, range {uv.min()} to {uv.max()}')
    row, col = divmod(i, 4)
    atlas[row*SIZE:(row+1)*SIZE, col*SIZE:(col+1)*SIZE] = coverage(uv, faces)


def chunk(kind, body):
    return struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body))


png = b'\x89PNG\r\n\x1a\n'
png += chunk(b'IHDR', struct.pack('>IIBBBBB', *atlas.shape, 8, 0, 0, 0, 0))
png += chunk(b'IDAT', zlib.compress(b''.join(b'\0' + r.tobytes() for r in atlas), 9))
png += chunk(b'IEND', b'')
(ASSETS / 'textures/ignaroth_flight.png').write_bytes(png)
print('Flight atlas', len(png), 'bytes')
