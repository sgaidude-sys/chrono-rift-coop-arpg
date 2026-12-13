# Chrono-Rift prologue cove: terrain material that blends four BlenderKit texture sets by the
# 'splat' colour attribute (R sand, G wet sand, B rock, A grass). The same layers and tile
# sizes are used by the three.js splat shader in the game, so Blender previews what ships.
import bpy

LAYERS = [  # (splat channel, BlenderKit material, tile size in metres, colour multiplier)
    ('R', 'Beach Sand', 3.0, None),
    ('G', 'Wet sand', 3.5, None),
    ('B', 'Cliff Rock', 7.0, (0.62, 0.55, 0.47)),   # pull the pale rock toward the scanned cliff slabs
    ('A', 'Grass Ground Meadow PBR Scan', 4.0, None),
]


def find_images(mat_name):
    m = bpy.data.materials[mat_name]
    got = {}
    for n in m.node_tree.nodes:
        if n.type != 'TEX_IMAGE' or not n.image:
            continue
        nm = n.image.name.lower()
        if any(k in nm for k in ('base_color', 'basecolor', 'albedo', 'diffuse', '_col')):
            got.setdefault('color', n.image)
        elif 'normal' in nm or '_nrm' in nm:
            got.setdefault('normal', n.image)
        elif 'rough' in nm:
            got.setdefault('rough', n.image)
        elif nm.endswith('ao.jpg') or 'ambientocclusion' in nm:
            got.setdefault('ao', n.image)
    return got


def build():
    mat = bpy.data.materials.get('Cove_Ground') or bpy.data.materials.new('Cove_Ground')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    N, L = nt.nodes, nt.links
    out = N.new('ShaderNodeOutputMaterial'); out.location = (1400, 0)
    bsdf = N.new('ShaderNodeBsdfPrincipled'); bsdf.location = (1100, 0)
    L.new(bsdf.outputs[0], out.inputs[0])
    tc = N.new('ShaderNodeTexCoord'); tc.location = (-1400, 0)
    attr = N.new('ShaderNodeAttribute'); attr.attribute_name = 'splat'; attr.location = (-1400, -400)
    sep = N.new('ShaderNodeSeparateColor'); sep.location = (-1200, -400)
    L.new(attr.outputs['Color'], sep.inputs[0])
    weight = {'R': sep.outputs[0], 'G': sep.outputs[1], 'B': sep.outputs[2], 'A': attr.outputs['Alpha']}
    col = rough = nrm = None
    y = 600
    for ch, mname, tile, tint in LAYERS:
        imgs = find_images(mname)
        mp = N.new('ShaderNodeMapping'); mp.location = (-1100, y)
        mp.inputs['Scale'].default_value = (1 / tile, 1 / tile, 1 / tile)
        L.new(tc.outputs['Object'], mp.inputs['Vector'])
        def tex(img, cs):
            t = N.new('ShaderNodeTexImage'); t.image = img; t.location = (-850, y)
            t.projection = 'BOX'; t.projection_blend = 0.25        # box projection keeps cliffs from stretching
            img.colorspace_settings.name = cs
            L.new(mp.outputs[0], t.inputs[0])
            return t.outputs['Color']
        c = tex(imgs['color'], 'sRGB')
        if tint:
            tm = N.new('ShaderNodeMix'); tm.data_type = 'RGBA'; tm.blend_type = 'MULTIPLY'; tm.location = (-550, y)
            tm.inputs[0].default_value = 1.0
            L.new(c, tm.inputs[6]); tm.inputs[7].default_value = (*tint, 1.0)
            c = tm.outputs[2]
        r = tex(imgs['rough'], 'Non-Color') if 'rough' in imgs else None
        n = tex(imgs['normal'], 'Non-Color')
        if col is None:
            col, rough, nrm = c, r, n
        else:
            def mix(a, b):
                m = N.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.location = (-300, y)
                L.new(weight[ch], m.inputs[0]); L.new(a, m.inputs[6]); L.new(b, m.inputs[7])
                return m.outputs[2]
            col = mix(col, c)
            nrm = mix(nrm, n)
            if r is not None and rough is not None:
                rough = mix(rough, r)
        y -= 420
    L.new(col, bsdf.inputs['Base Color'])
    if rough is not None:
        L.new(rough, bsdf.inputs['Roughness'])
    nm = N.new('ShaderNodeNormalMap'); nm.location = (800, -300); nm.inputs['Strength'].default_value = 0.8
    L.new(nrm, nm.inputs['Color']); L.new(nm.outputs[0], bsdf.inputs['Normal'])
    ob = bpy.data.objects['Cove_Terrain']
    ob.data.materials.clear(); ob.data.materials.append(mat)
    return mat


build()
print('Cove_Ground built')
