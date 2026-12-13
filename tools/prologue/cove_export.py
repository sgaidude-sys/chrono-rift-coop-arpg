# Chrono-Rift prologue cove: export everything the game needs into tools/prologue/out/
# (run inside Blender after the other cove_*.py scripts). cove_pack.py then scrambles it into one file.
#   props.glb      every placed asset (linked duplicates share meshes), WebP textures
#   terrain.bin    'CVT1', nx, ny, x0, y0, step (Blender metres), then nx*ny float32 heights, nx*ny RGBA8 splat
#   sky.png        the cloud sky panorama, tone-mapped (packed as WebP)
#   tex/*.png|jpg  the four ground layers' colour / normal / roughness maps
# Blender -> game axes: game X = x, game Y = z, game Z = -y (the glTF convention).
import bpy, os, struct, shutil

OUT = r'C:\Users\Desmond\OneDrive\Documents\Co Op ARPG\tools\prologue\out'
os.makedirs(os.path.join(OUT, 'tex'), exist_ok=True)
sc = bpy.data.scenes['Prologue_Cove']
bpy.context.window.scene = sc

# ---- props
# small props get 512 px textures (they are a few metres across; 1K is wasted on them)
SMALL = ('A_Scan_Beach_rock', 'A_Beach_rock_ground', 'A_Grass_cluster', 'A_Driftwood_Log', 'A_Rowboat', 'A_Coast_Rocks_05')
_done = set()
for n in SMALL:
    for m in bpy.data.objects[n].data.materials:
        for nd in (m.node_tree.nodes if m and m.use_nodes else []):
            if nd.type == 'TEX_IMAGE' and nd.image and nd.image.name not in _done and nd.image.size[0] > 512:
                _done.add(nd.image.name); nd.image.scale(512, 512)
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.collections['Cove_Props'].objects:
    o.hide_set(False)
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'props.glb'), export_format='GLB', use_selection=True,
                          export_image_format='WEBP', export_image_quality=80, export_apply=False,   # False: linked copies share one mesh
                          export_cameras=False, export_lights=False, export_animations=False)

# ---- terrain grid (the generator's own grid, read back from the mesh)
import importlib.util
spec = importlib.util.spec_from_file_location('ct', r'C:\Users\Desmond\OneDrive\Documents\Co Op ARPG\tools\prologue\cove_terrain.py')
ter = bpy.data.objects['Cove_Terrain']
me = ter.data
X0, Y0, STEP = -130.0, -100.0, 2.0
nx = int(round((max(v.co.x for v in me.vertices) - X0) / STEP)) + 1
ny = len(me.vertices) // nx
ca = me.color_attributes['splat']
with open(os.path.join(OUT, 'terrain.bin'), 'wb') as f:
    f.write(b'CVT1'); f.write(struct.pack('<2i3f', nx, ny, X0, Y0, STEP))
    f.write(struct.pack('<%df' % len(me.vertices), *[v.co.z for v in me.vertices]))
    f.write(bytes(int(max(0, min(255, round(c * 255)))) for d in ca.data for c in d.color))

# ---- ground textures
LAYERS = [('sand', 'Beach Sand'), ('wet', 'Wet sand'), ('rock', 'Cliff Rock'), ('grass', 'Grass Ground Meadow PBR Scan')]
import sys
sys.path.insert(0, os.path.dirname(OUT))
for key, mname in LAYERS:
    m = bpy.data.materials[mname]
    for n in m.node_tree.nodes:
        if n.type != 'TEX_IMAGE' or not n.image:
            continue
        nm = n.image.name.lower()
        kind = ('color' if any(k in nm for k in ('base_color', 'basecolor', 'albedo', 'diffuse')) else
                'normal' if 'normal' in nm else 'rough' if 'rough' in nm else None)
        if not kind:
            continue
        src = bpy.path.abspath(n.image.filepath, library=n.image.library)
        ext = os.path.splitext(src)[1].lower() or '.png'
        dst = os.path.join(OUT, 'tex', '%s_%s%s' % (key, kind, ext))
        if os.path.exists(src):
            shutil.copyfile(src, dst)
        else:                                   # packed / generated: let Blender write it
            img = n.image.copy(); img.filepath_raw = dst; img.file_format = 'PNG'; img.save(); bpy.data.images.remove(img)

# ---- sky: tone-mapped panorama through the scene's view transform
env = next(n for n in sc.world.node_tree.nodes if n.type == 'TEX_ENVIRONMENT').image
sky = env.copy(); sky.scale(2048, 1024)
sky.save_render(os.path.join(OUT, 'sky.png'), scene=sc)
bpy.data.images.remove(sky)
mp = next((n for n in sc.world.node_tree.nodes if n.type == 'MAPPING'), None)
sun = bpy.data.objects.get('Cove_Sun')
meta = {'skyRotZ': mp.inputs['Rotation'].default_value[2] if mp else 0.0,
        'sunRot': list(sun.rotation_euler) if sun else None}
import json
open(os.path.join(OUT, 'meta.json'), 'w').write(json.dumps(meta))
print('exported', sorted(os.listdir(OUT)), sorted(os.listdir(os.path.join(OUT, 'tex'))))
