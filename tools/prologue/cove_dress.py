# Chrono-Rift prologue cove: place the (decimated) BlenderKit assets on Cove_Terrain.
# Run inside Blender after cove_terrain.py. Source assets are kept hidden as 'A_*' objects;
# placed copies are linked duplicates named 'P_<asset>_<n>' in the 'Cove_Props' collection.
import bpy, math, random
from mathutils import Vector, Euler

sc = bpy.data.scenes['Prologue_Cove']
terrain = bpy.data.objects['Cove_Terrain']
random.seed(7)

col = bpy.data.collections.get('Cove_Props')
if col:
    for o in list(col.objects):
        bpy.data.objects.remove(o, do_unlink=True)
else:
    col = bpy.data.collections.new('Cove_Props')
    sc.collection.children.link(col)


def ground(x, y):
    dg = bpy.context.evaluated_depsgraph_get()
    hit, loc, nor, *_ = sc.ray_cast(dg, Vector((x, y, 200)), Vector((0, 0, -1)))
    # only the terrain counts as ground
    if hit:
        tm = terrain.matrix_world.inverted()
        ok, l2, n2, _ = terrain.ray_cast(tm @ Vector((x, y, 200)), Vector((0, 0, -1)))
        if ok:
            return (terrain.matrix_world @ l2).z, n2
    return 0.0, Vector((0, 0, 1))


def base_offset(src):
    # lowest local z, so the asset's bottom sits on the ground
    return min((v.co.z for v in src.data.vertices), default=0.0)


def place(asset, x, y, rot_z=0.0, scale=1.0, sink=0.0, tilt=(0.0, 0.0), z=None, align=0.0):
    src = bpy.data.objects['A_' + asset]
    o = src.copy()                      # linked duplicate: shares the mesh
    o.name = 'P_%s_%d' % (asset, len(col.objects))
    col.objects.link(o)
    gz, n = ground(x, y)
    if z is None:
        z = gz - base_offset(src) * scale - sink
    o.location = (x, y, z)
    rx, ry = tilt
    if align:
        # lean toward the slope normal
        rx += math.atan2(-n.y, n.z) * align
        ry += math.atan2(n.x, n.z) * align
    o.rotation_euler = Euler((rx, ry, rot_z))
    o.scale = (scale, scale, scale)
    o.hide_render = False
    o.hide_set(False)
    return o


def hide_sources():
    for o in bpy.data.objects:
        if o.name.startswith('A_'):
            o.hide_set(True)
            o.hide_render = True
            o.location = (0, -400, -50)


hide_sources()

_rb = bpy.data.objects['A_Rowboat'].data
if len(_rb.materials) > 1 and _rb.materials[1] and not any(n.type == 'TEX_IMAGE' for n in _rb.materials[1].node_tree.nodes):
    _rb.materials[1] = _rb.materials[0]

# --- the wreck: run aground on the west side of the bay, listing to port, half sunk
_sh = bpy.data.objects['A_Dutch_Ship_Medium']
if any(m and 'sails' in m.name for m in _sh.data.materials):          # torn away: no sails left on the wreck
    import bmesh
    _bm = bmesh.new(); _bm.from_mesh(_sh.data)
    _si = [i for i, m in enumerate(_sh.data.materials) if m and 'sails' in m.name]
    bmesh.ops.delete(_bm, geom=[f for f in _bm.faces if f.material_index in _si], context='FACES')
    _bm.to_mesh(_sh.data); _bm.free()
_w = place('Dutch_Ship_Medium', -46, -18, rot_z=math.radians(62), tilt=(math.radians(-26), math.radians(9)), z=-5.8)
_w.scale = (1.5, 1.5, 1.5)

# --- where the hero wakes: centre of the beach, with a smashed rowboat and driftwood around
place('Rowboat', -7.5, 3.5, rot_z=math.radians(128), tilt=(math.radians(8), math.radians(-24)), sink=0.35)   # on its side, half buried
for (x, y, r, s) in [(4, 1.5, 20, 0.95), (-3, 9, 95, 0.8), (11, 7, 160, 1.1), (-16, -1, 40, 0.9),
                     (22, 3, 75, 1.25), (-27, 6, 12, 1.0), (31, 12, 140, 0.9), (-12, 15, 60, 0.75)]:
    place('Driftwood_Log', x, y, rot_z=math.radians(r), scale=s, sink=0.06)

# --- beach rocks scattered along the tide line
for i in range(14):
    x = random.uniform(-62, 62)
    if abs(x) < 9:
        continue
    y = -9 + random.uniform(-3, 18)
    place(random.choice(['Scan_Beach_rock', 'Beach_rock_ground']), x, y,
          rot_z=random.uniform(0, 6.28), scale=random.uniform(0.6, 1.4), sink=0.15)

# --- rock shelves where the headlands meet the sea
place('Coast_Rocks_02', -78, -32, rot_z=math.radians(80), scale=1.0, z=-1.6)
place('Coast_Rocks_02', 82, -30, rot_z=math.radians(-75), scale=0.9, z=-1.4)
place('Coast_Rocks_03', -66, -12, rot_z=math.radians(105), scale=1.0, sink=0.8)
place('Coast_Rocks_03', 64, -9, rot_z=math.radians(-60), scale=1.1, sink=0.8)
for (x, y, r, s) in [(-58, 2, 30, 1.6), (55, 4, -40, 1.5), (-40, 22, 0, 1.2), (44, 18, 70, 1.3), (18, 25, 120, 1.1), (-22, 26, 200, 1.2)]:
    place('Coast_Rocks_05', x, y, rot_z=math.radians(r), scale=s, sink=0.4)

# --- sea stacks off the headlands
place('Rocky_Cliff_Photoscan', -100, -58, rot_z=math.radians(30), scale=0.9, z=-8)
place('Rocky_Cliff_Photoscan', 104, -66, rot_z=math.radians(200), scale=0.75, z=-8)

# --- cliff slabs (each ~41 m long, 9 m deep, 10 m tall, long axis = local X) laid along the foot
#     of the back cliff so the lower band of the cliff is real scanned rock
def cliff_foot_y(x, h=2.0):
    y = 0.0
    while y < 80:
        if ground(x, y)[0] >= h:
            return y
        y += 0.5
    return y


for (x, r, s) in [(-58, 8, 1.15), (-22, -4, 1.25), (14, 6, 1.1), (78, -70, 1.0), (-80, 72, 1.05)]:
    y = cliff_foot_y(x) + 5.0          # pushed back so the front face sits at the cliff foot
    place('Coastal_Cliff_02', x, y, rot_z=math.radians(r), scale=s, z=ground(x, y - 5)[0] - 1.2)

# a second, higher tier set back into the cliff (the terrain face above the first row is bare otherwise)
for (x, r, s) in [(-44, 6, 1.2), (-4, -8, 1.3), (-70, 10, 1.0), (22, 2, 1.05)]:   # scans are open shells: always face the sea
    y = cliff_foot_y(x, 10.0) + 4.0
    place('Coastal_Cliff_02', x, y, rot_z=math.radians(r), scale=s, z=ground(x, y - 4)[0] - 1.5)

# --- dune grass at the back of the beach and on the clifftop
for i in range(60):
    x = random.uniform(-70, 70)
    y = random.uniform(22, 34) if i < 26 else random.uniform(58, 120)
    if 30 < x < 75 and y < 70:
        continue
    gz, n = ground(x, y)
    if n.z < 0.85:
        continue
    place('Grass_cluster', x, y, rot_z=random.uniform(0, 6.28), scale=random.uniform(1.4, 2.6), sink=0.05)

print('placed', len(col.objects))
