# Chrono-Rift prologue cove: terrain generator (run inside Blender; scene 'Prologue_Cove').
# Blender units = metres, Z up. Sea level = 0. The beach faces -Y (the open sea).
import bpy, bmesh, math
from mathutils import noise, Vector

X0, X1, Y0, Y1, STEP = -130.0, 130.0, -100.0, 150.0, 2.0
TOP = 22.0


def sm(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def n2(x, y, s, o=0.0):
    return noise.noise(Vector((x * s + o, y * s - o, 0.37)))


def shore_y(x):
    # crescent bay: the waterline curves inland in the middle of the cove
    # 0 at the centre -> the water reaches furthest inland there; the ends of the bay sit 10 m further out
    return -4.0 - 10.0 * (1 - math.cos(min(1.0, abs(x) / 95.0) * math.pi * 0.5) ** 2) + 4.0 * n2(x, 0, 0.03)


def height(x, y):
    sy = shore_y(x)
    d = y - sy                                   # metres inland of the waterline
    h = 0.07 * d if d > 0 else 0.18 * d          # beach rises gently, sea floor falls away
    h = max(h, -9.0)
    h += 0.35 * n2(x, y, 0.08, 3) * sm(4, 18, d)  # ripples / low dunes
    back = sm(34 + 6 * n2(x, 0, 0.04, 9), 52, d)                       # back cliff
    side = sm(70 + 6 * n2(0, y, 0.05, 5), 96, abs(x)) * sm(-60, -20, y)  # headlands
    cliff = max(back, side)
    top = TOP + 2.5 * n2(x, y, 0.035, 11)
    # island rim: the plateau falls into the sea near the map edge (cliffs all round)
    edge = min(x - X0, X1 - x, Y1 - y)
    rim = sm(34, 12, edge + 6 * n2(x, y, 0.05, 21))
    # east ramp: a path cut along the cliff from the beach up to the plateau
    ramp_t = sm(38, 76, x) if x > 0 else 0.0
    ramp_c = 30 + ramp_t * 40
    on_ramp = sm(9.0, 4.0, abs(d - ramp_c)) * sm(30, 40, x) * (1 - sm(86, 92, x))
    ramp_h = 2.4 + ramp_t * (top - 2.4)
    hc = h + (top - h) * cliff
    if cliff > 0.05 and hc > ramp_h:
        hc = hc + (ramp_h - hc) * on_ramp
    hc += 1.6 * n2(x, y, 0.18, 7) * cliff * (1 - cliff) * 4               # rough cliff faces
    hc = hc + (-8.0 - hc) * rim * (1 if cliff > 0.5 else rim)            # outer cliffs into the sea
    hc += 2.0 * n2(x, y, 0.15, 31) * rim * (1 - rim) * 4
    return hc, d, cliff, on_ramp, rim


def build():
    sc = bpy.data.scenes['Prologue_Cove']
    old = bpy.data.objects.get('Cove_Terrain')
    mats = list(old.data.materials) if old else []
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    bm = bmesh.new()
    nx = int((X1 - X0) / STEP) + 1
    ny = int((Y1 - Y0) / STEP) + 1
    verts, info = [], []
    for j in range(ny):
        for i in range(nx):
            x, y = X0 + i * STEP, Y0 + j * STEP
            r = height(x, y)
            verts.append(bm.verts.new((x, y, r[0])))
            info.append(r)
    bm.verts.ensure_lookup_table()
    for j in range(ny - 1):
        for i in range(nx - 1):
            a = j * nx + i
            bm.faces.new((verts[a], verts[a + 1], verts[a + nx + 1], verts[a + nx]))
    bm.normal_update()
    me = bpy.data.meshes.new('Cove_Terrain')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('Cove_Terrain', me)
    sc.collection.objects.link(ob)
    for m in mats:
        me.materials.append(m)
    ca = me.color_attributes.new('splat', 'BYTE_COLOR', 'POINT')
    for k, v in enumerate(me.vertices):
        h, d, c, ramp, rim = info[k]
        slope = 1.0 - max(0.0, v.normal.z)
        rock = max(sm(0.18, 0.42, slope), c * (1 - sm(19.5, 21.5, h)), rim * (1 - sm(19.5, 21.5, h)))
        rock = rock * (1 - ramp * 0.85)
        wet = sm(3.5, -0.5, d) * (1 - rock) * (1 - rim)
        grass = sm(19.0, 21.0, h) * (1 - sm(0.22, 0.4, slope))
        sand = max(0.0, 1 - rock - wet - grass)
        tot = sand + wet + rock + grass
        ca.data[k].color = (sand / tot, wet / tot, rock / tot, grass / tot)
    for p in me.polygons:
        p.use_smooth = True
    print('terrain', len(me.vertices), 'verts', len(me.polygons), 'faces',
          'h', round(min(i[0] for i in info), 1), round(max(i[0] for i in info), 1))
    return ob


build()
