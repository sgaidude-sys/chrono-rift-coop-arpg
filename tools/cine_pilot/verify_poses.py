"""Verify the saved Blender studies against the final Three.js samples."""
from pathlib import Path
import sys
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bake_contacts import out, load_scene, matrix, vertices

bpy.ops.wm.open_mainfile(filepath=str(out/'Chrono-Rift-Contact-Studies.blend'))
scene = bpy.context.scene
assert len(scene.timeline_markers) == scene.frame_end == 25
hero, lyra, king, knight = (bpy.data.objects[name] for name in (
    'Heroine', 'Lyra • Seraph', 'Malakor • mortal', 'Malakor • knight'))
hands = 0
for marker in scene.timeline_markers:
    scene.frame_set(marker.frame)
    film, time = marker.name.split(' | ')
    sample = load_scene(film, prefix='final')[float(time[:-1])]
    cast = [lyra, king] if film == 'the_oath' else [hero, lyra, knight]
    blade = bpy.data.objects['Malakor • Chrono steel']
    if not blade.hide_render:
        low = min((blade.matrix_world @ v.co).z for v in blade.data.vertices)
        assert abs(low*1000 - sample['knightSword']['min']) < 1.1, (marker.name, low)
    for arm, actor in zip(cast, sample['actors']):
        if not actor or (film == 'last_time' and arm == knight and marker.frame > 1):
            continue
        assert any(not o.hide_viewport and not o.hide_render
                   for o in arm.children_recursive if o.type == 'MESH'), (marker.name, arm.name)
        for bone in (['mixamorig:LeftHand','mixamorig:RightHand'] if arm == knight else ['hand_l','hand_r']):
            actual = arm.matrix_world @ arm.pose.bones[bone].head
            rest = arm.matrix_world @ arm.data.bones[bone].matrix_local
            deformed = matrix(actor['data']['deform'][bone.replace(':','')]) @ rest
            error = (actual - deformed.translation).length
            assert error < .001, (marker.name, arm.name, bone, error)
            hands += 1
        clearance = vertices(arm)[:,2].min() - bpy.data.objects['Contact plane'].location.z
        assert clearance >= -.0001, (marker.name, arm.name, clearance)
print('Verified', hands, 'wrist positions and mesh clearance in', scene.frame_end, 'studies')
