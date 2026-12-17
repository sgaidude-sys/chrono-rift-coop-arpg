"""Run in Blender background mode on the original game GLBs.

Build a rest-pose BVH per mesh in Blender and append compact vertex occlusion
and pigment variation. Preserve the source rig, clips, UVs and packed WebP data
byte-for-byte instead of round-tripping them through the animation exporter.
"""
import json
import math
from pathlib import Path
import struct
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1] / 'public/assets/models/monsters/qm'
CREATURES = ('blob_greenblob tm_rift_rat tm_cluckbeast basic_frog blob_pinkblob '
             'basic_wasp tm_sporecap big_mushroomking tm_prowler tm_thicket_hound '
             'basic_spider basic_snake basic_snake_angry tm_thumper tm_glade_pecker '
             'blob_birb tm_monkroose fly_dragon more_dragon').split()
PIGMENT = {
    'DarkGreen': [.048, .135, .086], 'LightGreen': [.28, .37, .18],
    'Green': [.15, .24, .078], 'Yellow': [.68, .35, .065],
    'Red': [.45, .05, .021], 'DarkRed': [.17, .032, .023],
    'Teeth': [.82, .71, .5], 'LightBlue': [.32, .43, .48],
}


def smooth_dragon(doc, data):
    # The two small dragons split their vertices at every flat face. Average
    # normals across coincident seams within a material, leaving sharp creases.
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            attrs = prim['attributes']
            def vectors(key, fmt):
                acc = doc['accessors'][attrs[key]]
                view = doc['bufferViews'][acc['bufferView']]
                start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
                stride = view.get('byteStride', struct.calcsize(fmt))
                return [struct.unpack_from(fmt, data, start + j * stride) for j in range(acc['count'])]

            assert doc['accessors'][attrs['POSITION']]['componentType'] == 5126
            assert doc['accessors'][attrs['NORMAL']]['componentType'] == 5120
            coords = vectors('POSITION', '<3f')
            normals = [Vector(n).normalized() for n in vectors('NORMAL', '<3b')]
            groups = {}
            for p, n in zip(coords, normals):
                groups.setdefault(p, set()).add(tuple(n))
            start = len(data)
            for p, n in zip(coords, normals):
                avg = sum((Vector(v) for v in groups[p] if n.dot(Vector(v)) > .27), Vector())
                v = n.lerp(avg.normalized(), .82).normalized()
                data.extend(struct.pack('<3bx', *(round(127*x) for x in v)))
            doc['bufferViews'].append(dict(buffer=0, byteOffset=start, byteLength=len(data)-start,
                                           byteStride=4, target=34962))
            attrs['NORMAL'] = len(doc['accessors'])
            doc['accessors'].append(dict(bufferView=len(doc['bufferViews'])-1, componentType=5120,
                                         normalized=True, count=len(coords), type='VEC3'))
    for m in doc['materials']:
        pbr = m['pbrMetallicRoughness']
        color = {'Main': [.099, .024, .019], 'Wings': [.073, .011, .005],
                 'Belly': [.22, .103, .036], 'Claws': [.041, .031, .021]}.get(m.get('name'))
        if color:
            pbr['baseColorFactor'] = color + [1]
        if m.get('name') == 'Eyes':
            m['emissiveFactor'] = [1, .22, .012]


def bake(path, scenery=False):
    tag = 'meadowBake' if scenery else 'creatureBake'
    raw = path.read_bytes()
    size = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20+size])
    data = bytearray(raw[28+size:])
    dragon = path.stem in ('fly_dragon', 'more_dragon')
    version = doc['asset'].get('extras', {}).get(tag, 0)
    if version >= (2 if dragon else 1):
        return

    def read(i):
        acc = doc['accessors'][i]
        view = doc['bufferViews'][acc['bufferView']]
        start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        fmt = '<' + {'SCALAR': '', 'VEC3': '3', 'VEC4': '4'}[acc['type']] + {
            5120: 'b', 5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'
        }[acc['componentType']]
        step = view.get('byteStride', struct.calcsize(fmt))
        return [struct.unpack_from(fmt, data, start + j*step) for j in range(acc['count'])]

    for mesh in (doc['meshes'] if not version else []):
        vertices, faces, groups = [], [], []
        for prim in mesh['primitives']:
            attr = prim['attributes']
            assert prim.get('mode', 4) == 4
            base = len(vertices)
            vertices.extend(Vector(p) for p in read(attr['POSITION']))
            indices = [base + i for i, in read(prim['indices'])]
            faces.extend(zip(indices[::3], indices[1::3], indices[2::3]))
            groups.append((attr, base, read(attr['NORMAL'])))
        tree = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
        span = max(max(p[j] for p in vertices)-min(p[j] for p in vertices) for j in range(3))
        floor = min(v.y for v in vertices)
        height = max(.001, max(v.y for v in vertices) - floor)
        canopy = path.stem in ('real_maple', 'real_pine', 'bush', 'real_flowers')
        for attr, base, normals in groups:
            start = len(data)
            previous = read(attr['COLOR_0']) if 'COLOR_0' in attr else None
            if previous:
                assert doc['accessors'][attr['COLOR_0']]['componentType'] == 5121
            for i, normal in enumerate(normals):
                p = vertices[base+i]
                n = Vector(normal).normalized()
                axis = n.orthogonal().normalized()
                cross = n.cross(axis)
                origin = p + n * (span * .001)
                occlusion = 0
                for j in range(12):
                    a = j * 2.399963
                    h = (j + .5) / 12
                    ray = n * math.sqrt(h) + (axis * math.cos(a) + cross * math.sin(a)) * math.sqrt(1-h)
                    d = tree.ray_cast(origin, ray, span * .19)[3]
                    if d is not None:
                        occlusion += 1 - d / (span * .19)
                q = p / span
                pigment = noise.noise(q * 8) * .11 + noise.noise(q * 39) * .06
                k = min(1, max(.43, .94 - .63 * occlusion / 12 + pigment))
                if path.parent.name in ('giants', 'bosses'):
                    # Keep the existing normal / roughness detail readable in the dark.
                    k = .55 + .45 * k
                if scenery:
                    # Cutout leaf cards aren't opaque walls. Limit their cavity shadow,
                    # and bias the underside and ground contacts toward cool shade.
                    h = (p.y - floor) / height
                    edge = min(1, h * 5)
                    k = (.7 + .30*k if canopy else .29 + .71*k) * (.80 + .2*edge)
                    sun = max(0, n.y)*.45 + h*.55
                    tint = (.88 + .12*sun, .98, .86 + .1*(1-sun)) if canopy else (.98, .96, .92)
                    rgb = [round((previous[i][j] if previous else 255) * c) for j, c in enumerate(tint)]
                else:
                    rgb = previous[i] if previous else (255, 251, 250)
                data.extend([round(channel*k) for channel in rgb[:3]] + [previous[i][3] if previous and len(previous[i]) == 4 else 255])
            doc['bufferViews'].append(dict(buffer=0, byteOffset=start, byteLength=len(data)-start, target=34962))
            attr['COLOR_0'] = len(doc['accessors'])
            doc['accessors'].append(dict(bufferView=len(doc['bufferViews'])-1, componentType=5121,
                                         normalized=True, count=len(normals), type='VEC4'))
    for mat in ([] if scenery else doc['materials']):
        pbr = mat['pbrMetallicRoughness']
        name = mat.get('name')
        if name in PIGMENT:
            pbr['baseColorFactor'] = PIGMENT[name]+[1]
        if 'metallicRoughnessTexture' not in pbr:
            pbr['metallicFactor'] = 0
            pbr['roughnessFactor'] = .38 if path.stem.startswith('blob_') else .62
    if dragon:
        smooth_dragon(doc, data)
    doc['asset'].setdefault('extras', {})[tag] = 2 if dragon else 1
    doc['buffers'][0]['byteLength'] = len(data)
    meta = json.dumps(doc, separators=(',', ':')).encode()
    meta += b' ' * (-len(meta) % 4)
    result = (struct.pack('<4sIII4s', b'glTF', 2, 28+len(meta)+len(data), len(meta), b'JSON')
              + meta + struct.pack('<I4s', len(data), b'BIN\0') + data)
    path.write_bytes(result)
    print(path.stem, 'added bytes:', len(result)-len(raw), flush=True)


for creature in CREATURES:
    bake(ROOT / (creature + '.glb'))
bake(ROOT.parent / 'monster_imp.glb')
for giant in ('ignaroth', 'thornback'):
    bake(ROOT.parents[1] / 'bosses/giants' / (giant + '.glb'))
bake(ROOT.parents[1] / 'bosses/mycelord.glb')

# Desktop plant cards, scanned stones, fungi and the set dressing used in town.
# Buildings are generated at runtime. Preserve textures, transforms and the
# custom _CARDN normals that orient the leaf cards in the wind shader.
for asset in 'real_maple real_pine real_rocks real_flowers real_mushrooms bush'.split():
    bake(ROOT.parents[1] / 'env' / (asset + '.glb'), scenery=True)
for asset in ('prop_anvil prop_revive_shrine prop_cauldron prop_bookstand prop_wagon '
              'prop_barrel prop_crate prop_banner prop_torch prop_weaponstand bg_market_stall').split():
    bake(ROOT.parents[1] / 'props' / (asset + '.glb'), scenery=True)
