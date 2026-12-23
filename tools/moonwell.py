"""Sculpts the Moonwell (Whisperwood): basin stones, standing stones, the rock in the pool and the broken starter sword.

    blender -b -P tools/moonwell.py -- <out.glb> [preview.png]

No textures: the game projects its scanned cliff rock onto the stones (mmo_moonwell.js). Vertex colour carries
R = crevice shading, G = moss, B = the carved moon glyph (stones) or gold/leather/steel + rust (sword, see below).
"""
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector, Matrix, Euler
A = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; R = np.random.default_rng(11)

def fract(x): return x - np.floor(x)
def h3(i): return fract(np.sin(i @ np.array([127.1, 311.7, 74.7])) * 43758.5453)
def vnoise(p):
    i = np.floor(p); f = p - i; f = f * f * (3 - 2 * f); out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * h3(i + np.array([dx, dy, dz]))
    return out
def fbm(p, o=4):
    a, s, t = .5, 0, 0
    for k in range(o): s = s + a * vnoise(p * 2 ** k + k * 7.3); t += a; a *= .5
    return s / t
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def get(o): v = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', v); return v.reshape(-1, 3)
def put(o, v): o.data.vertices.foreach_set('co', v.ravel()); o.data.update()
def nor(o): v = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('normal', v); return v.reshape(-1, 3)
def act(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
def mod(o, kind, **k):
    m = o.modifiers.new('m', kind)
    for a, b in k.items(): setattr(m, a, b)
    act(o); bpy.ops.object.modifier_apply(modifier=m.name)

def rock(size, seed, facets=9, cut=.82, voxel=.05, rough=.05, taper=0, chips=5):
    """a block of the given size cut by random planes, then weathered: flat faces, worn edges, a few broken corners"""
    r = np.random.default_rng(seed); bpy.ops.mesh.primitive_cube_add(size=2); o = bpy.context.object
    s = np.array(size) / 2; mod(o, 'SUBSURF', levels=5, subdivision_type='SIMPLE')
    v = get(o); u = v.copy()
    for k in range(facets):
        n = r.normal(size=3); n /= np.linalg.norm(n); d = np.abs(n).sum() * r.uniform(cut - .1, cut + .06)
        e = u @ n - d; u -= np.outer(np.maximum(0, e), n)
    if taper: u[:, :2] *= (1 - taper * (u[:, 2:3] + 1) / 2)
    put(o, u * s); mod(o, 'REMESH', mode='VOXEL', voxel_size=voxel)
    mod(o, 'SMOOTH', factor=.5, iterations=3)
    v = get(o); n = nor(o); q = v * 1.6 + seed
    d = (fbm(q, 4) - .5) * rough * 3.2 + (np.abs(fbm(q * 2.3 + 9, 3) - .5) - .12) * rough * 1.6
    st = np.sin(v[:, 2] * 9 + fbm(q * .8, 2) * 7) * rough * .22                              # bedding lines
    put(o, v + n * (d + st)[:, None]); return o

def paint(o, moss=.5, glyph=None, base=0.):
    v = get(o); n = nor(o); m = o.data
    # crevices: how far a vertex sits below its own neighbourhood
    ed = np.empty(len(m.edges) * 2, int); m.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2); sm = v.copy()
    for _ in range(9):
        a = sm.copy(); c = np.ones(len(v)); np.add.at(a, ed[:, 0], sm[ed[:, 1]]); np.add.at(a, ed[:, 1], sm[ed[:, 0]]); np.add.at(c, ed[:, 0], 1); np.add.at(c, ed[:, 1], 1); sm = a / c[:, None]
    cv = np.einsum('ij,ij->i', v - sm, n); ao = np.clip(.62 + cv * 16, .12, 1) * (.55 + .45 * ss(base, base + .7, v[:, 2]))
    w = fbm(v * 1.7 + 3, 3); g = ss(.1, .75, n[:, 2] + (w - .5) * 1.7 - .55 + moss) * ss(.32, .6, w + moss * .25); g = np.maximum(g, ss(.5, 0, v[:, 2] - base - (w - .4) * .8) * .75 * min(1, moss * 2))
    b = np.zeros(len(v)) if glyph is None else glyph(v, n)
    ca = m.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.stack([ao, g, b, np.ones(len(v))], 1).ravel()); m.color_attributes.active_color_index = 0
def finish(o, name, tris):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris: mod(o, 'DECIMATE', ratio=tris / n)
    o.name = o.data.name = name; print("made", name, flush=True)
    for p in o.data.polygons: p.use_smooth = True
    act(o); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38)) if hasattr(bpy.ops.object, 'shade_smooth_by_angle') else None
    return o
def join(L):
    act(L[0]); [o.select_set(True) for o in L]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); return L[0]
OUT = []

# ---- the basin: two uneven courses of worn blocks round the water, one gap where the edge has slumped
def basin():
    L = []; n = 15; a = 0
    for i in range(n):
        w = 2 * math.pi / n * R.uniform(.86, 1.12); a += w
        if i in (4,): continue
        h = R.uniform(.62, .98); o = rock((2 * 3.95 * math.sin(w / 2) * 1.12, R.uniform(.85, 1.15), h), 100 + i, 7, .9, .055, .035)
        o.location = (math.cos(a) * 4.05, math.sin(a) * 4.05, h / 2 - .22); o.rotation_euler = (R.uniform(-.07, .07), R.uniform(-.06, .06), a + math.pi / 2 + R.uniform(-.07, .07)); L.append(o)
    for i in range(17):                                              # tumbled ones outside and in the shallows
        a = R.uniform(0, 6.283) if i > 3 else 4.6 / n * 6.283 + R.uniform(-.2, .2); d = R.uniform(4.9, 6.1) if i > 5 else R.uniform(3.1, 4.6); s = R.uniform(.3, .75)
        o = rock((s * 1.5, s * 1.1, s), 140 + i, 9, .74, .05, .035); o.location = (math.cos(a) * d, math.sin(a) * d, s * .18); o.rotation_euler = (R.uniform(-.4, .4), R.uniform(-.4, .4), R.uniform(0, 6)); L.append(o)
    o = join(L); paint(o, .42); return finish(o, 'basin', 17000)
OUT.append(basin())

# ---- the rock in the middle of the pool that holds the sword
def altar():
    a = rock((1.9, 1.5, 1.35), 201, 10, .74, .045, .05, .28); b = rock((1.2, 1.0, .8), 207, 9, .76, .045, .045); c = rock((.8, .9, .6), 211, 9, .76, .045, .045)
    a.location = (0, 0, .42); b.location = (.95, -.35, .16); b.rotation_euler = (.2, -.3, .7); c.location = (-.9, .45, .1); c.rotation_euler = (-.2, .25, 1.9)
    o = join([a, b, c]); paint(o, .38); return finish(o, 'altar', 5200)
OUT.append(altar())

# ---- standing stones: tall slabs, leaning, one snapped; a crescent moon and three rings cut in the face
def standing(i, size, seed, snap):
    o = rock(size, seed, 8, .86, .055, .055, .24); v = get(o); v[:, 2] += size[2] / 2 - .5
    if snap:                                                         # sheared off at a slant, with a ragged top
        top = size[2] * .62 + v[:, 0] * .55 + (fbm(v * 3.1 + seed, 3) - .5) * .55; v[:, 2] = np.minimum(v[:, 2], top)
    put(o, v); cz = size[2] * (.40 if snap else .58); r0 = size[0] * .25
    def carve(v, n):
        x, z = v[:, 0], v[:, 2] - cz; f = (n[:, 1] < -.55) & (v[:, 1] < 0)
        d = np.hypot(x, z); e = np.hypot(x - r0 * .42, z - r0 * .12); k = ss(.02, -.02, d - r0) * ss(-.02, .02, e - r0 * .82)
        for j in range(3): zz = v[:, 2] - cz + r0 * (1.75 + j * .62); q = np.abs(np.hypot(x, zz) - r0 * .17); k = np.maximum(k, ss(.045, .012, q))
        return k * f
    mod(o, 'SUBSURF', levels=1, subdivision_type='SIMPLE'); v = get(o); n = nor(o); g = carve(v, n); put(o, v - n * (g * .05)[:, None]); paint(o, .3, lambda a, b: g); return finish(o, f'stand{i}', 4200)
OUT += [standing(0, (1.35, .72, 4.3), 301, False), standing(1, (1.15, .8, 3.5), 317, False), standing(2, (1.45, .75, 4.0), 331, True)]

# ---- the sword. Vertex colour here: R = shading, G = rust and dirt, B = material (0 steel, .5 leather, 1 brass)
def tint(o, mat, rust=0.):
    v = get(o); q = fbm(v * 9 + 5, 4); d = fbm(v * 31 + 2, 2); ao = .8 + .2 * d; g = np.clip(ss(.52, .72, q) * .8 + rust, 0, 1)
    if callable(mat): b, ao2 = mat(v); ao = ao * ao2
    else: b = np.full(len(v), mat)
    ca = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.stack([ao, g, b, np.ones(len(v))], 1).ravel()); o.data.color_attributes.active_color_index = 0; return o
def loft(rows, closed=True, cap=True):
    n = len(rows[0]); V = [tuple(float(c) for c in p) for r in rows for p in r]; F = [(j * n + s, j * n + (s + 1) % n, (j + 1) * n + (s + 1) % n, (j + 1) * n + s) for j in range(len(rows) - 1) for s in range(n)]
    if cap: F += [tuple(range(n))[::-1], tuple((len(rows) - 1) * n + s for s in range(n))]
    m = bpy.data.meshes.new('l'); m.from_pydata(V, [], F); m.update(); o = bpy.data.objects.new('l', m); sc.collection.objects.link(o); b = bmesh.new(); b.from_mesh(m); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free(); m.update(); return o
def sword():
    # point down: z = 0 is where the blade enters the rock, the grip is on top
    rows = []; N = 72; L0, L1 = -.32, 1.42
    for j in range(N + 1):
        z = L0 + (L1 - L0) * j / N; u = (z - L0) / (L1 - L0); w = .064 + .022 * u; t = .0125 + .004 * u; full = .55 * ss(.12, .3, u)       # half width, half thickness, fuller depth
        nl = max(0, (fract(np.sin(j * 12.9) * 437.5) - .74)) * .045; nr = max(0, (fract(np.sin(j * 7.3 + 2) * 917.1) - .74)) * .045       # nicks along both edges
        if 40 <= j <= 43: nl += [.012, .03, .026, .01][j - 40]
        P = [(-w + nl, 0), (-w * .62, -t * .85), (-w * .34, -t), (-w * .2, -t * (1 - full)), (0, -t * (1 - full * 1.1)), (w * .2, -t * (1 - full)), (w * .34, -t), (w * .62, -t * .85), (w - nr, 0)]
        P += [(x, -y) for x, y in P[1:-1][::-1]]; rows.append([(x, y, z) for x, y in P])
    bl = tint(loft(rows), 0., .0); L = [bl]
    def ring(z, rx, ry, k=20, p=1.): return [(math.copysign(abs(math.cos(a)) ** p, math.cos(a)) * rx, math.copysign(abs(math.sin(a)) ** p, math.sin(a)) * ry, z) for a in [s / k * 2 * math.pi for s in range(k)]]
    # guard: swept arms with flared ends; one of them is snapped short
    for sx, ln in ((1, .30), (-1, .19)):
        rs = []; K = 14
        for j in range(K + 1):
            u = j / K; x = sx * (.03 + ln * u); rz = .034 - .012 * math.sin(u * 2.4) + (.02 * ss(.8, 1, u) if ln > .2 else 0); ry = .030 - .008 * u; z = 1.44 - .05 * u * u
            if ln < .2 and j == K: rz *= .7; x -= sx * .012
            rs.append([(x + (0 if j < K or ln > .2 else .016 * math.sin(a * 3)), math.sin(a) * ry, z + math.cos(a) * rz) for a in [s / 14 * 2 * math.pi for s in range(14)]])
        L.append(tint(loft(rs), 1., .12))
    L.append(tint(loft([ring(1.385, .05, .03, p=.7), ring(1.40, .062, .043, p=.7), ring(1.44, .066, .046, p=.7), ring(1.475, .058, .042, p=.7), ring(1.49, .04, .032)]), 1., .08))
    # grip: wood core under wound leather, each turn overlapping the last
    rs = []; K = 110
    for j in range(K + 1):
        u = j / K; z = 1.485 + .335 * u; b = .0245 + .006 * math.sin(math.pi * u) ; rs.append([(math.cos(a) * (b + .0042 * (1 - fract(np.array(u * 13 - a / 6.2832)))), math.sin(a) * .86 * (b + .0042 * (1 - fract(np.array(u * 13 - a / 6.2832)))), z) for a in [s / 20 * 2 * math.pi for s in range(20)]])
    L.append(tint(loft(rs), lambda v: (np.full(len(v), .5), .55 + .45 * ss(0, .4, fract((v[:, 2] - 1.485) / .335 * 13 - np.arctan2(v[:, 1], v[:, 0]) / 6.2832))), .0))
    # pommel: a faceted wheel with a moon-blue stone's empty socket
    L.append(tint(loft([ring(1.815, .024, .022, 10), ring(1.83, .034, .03, 10), ring(1.85, .052, .034, 10), ring(1.885, .058, .036, 10), ring(1.918, .05, .033, 10), ring(1.936, .026, .022, 10), ring(1.945, .012, .012, 10)]), 1., .1))
    o = join(L); return finish(o, 'sword', 99999)
OUT.append(sword())

for o in OUT: print(o.name, 'tris', sum(len(p.vertices) - 2 for p in o.data.polygons), [round(x, 2) for x in o.dimensions])
for o in bpy.context.selected_objects: o.select_set(False)
for o in OUT: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=A[0], export_format='GLB', use_selection=True, export_materials='NONE', export_animations=False, export_texcoords=False, export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
