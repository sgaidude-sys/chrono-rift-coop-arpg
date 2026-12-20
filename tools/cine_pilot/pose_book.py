"""Build an editable Blender pose reference. Each numbered frame is a separate
inspection pose. Disable the floor modifier to inspect the raw skinned mesh.
Source meshes are never overwritten.
"""
from pathlib import Path
import sys
import bpy
from mathutils import Matrix, Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
from bake_contacts import assets, rig, load_scene, set_pose, out, matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.name='Chrono-Rift | Contact studies'
hero=rig('heroes/hero_vanguard')
lyra=rig('npcs/npc_ranger')
king=rig('npcs/npc_scholar')
knight=rig('bosses/giants/malakor_knight_lite')
# The raw GLB contains the obsolete weapon. Use the same prop and
# final transform as the game in both the fallen and standing shots.
old=bpy.data.objects.get('Scythe')
if old:
    old.hide_render=True
    old.hide_set(True)
bpy.ops.import_scene.gltf(filepath=str(assets/'weapons/Sword_Golden.glb'))
broadsword=next(o for o in bpy.context.selected_objects if o.type=='MESH')
broadsword.name='Malakor • Chrono steel'
actors=[hero,lyra,king,knight]
for a,n in zip(actors,['Heroine','Lyra • Seraph','Malakor • mortal','Malakor • knight']):
    a.animation_data_clear()
    a.name=n
    a.show_in_front=False
    a.data.display_type='STICK'
    a.hide_set(True)

def key_visible(obj,vis):
    obj.hide_viewport=obj.hide_render=not vis
    obj.keyframe_insert('hide_viewport')
    obj.keyframe_insert('hide_render')

# Contact proxy for the shared starter blade. Dimensions match the player.
bpy.ops.object.empty_add(type='PLAIN_AXES')
blade=bpy.context.object
blade.name='Starter sword | contact proxy'
blade.empty_display_size=.025
for label,xyz,dim in [('Wrapping',(0,.04,0),(.033,.19,.033)),('Guard',(0,-.074,0),(.235,.03,.032)),('Blade',(0,-.31,0),(.076,.468,.014))]:
    bpy.ops.mesh.primitive_cube_add(size=1)
    part=bpy.context.object
    part.name=label
    part.parent=blade
    part.location=xyz
    part.dimensions=dim
bpy.ops.mesh.primitive_plane_add(size=15)
ground=bpy.context.object
ground.name='Contact plane'
ground.display_type='WIRE'
base={a:[o for o in a.children_recursive if o.type=='MESH' and not o.hide_render]for a in actors}
# Reproduce the filmed skin correction after Blender's Armature modifier.
# The plane is a contact reference for these poses. The water and the
# cutout in the ledge are only rendered by the game.
def floor_modifier(obj):
    row=obj.matrix_world[2]
    up=Vector(row[:3])
    key=tuple(round(v,6) for v in row)
    if key in groups:
        obj.modifiers.new('Contact • floor','NODES').node_group=groups[key]
        return
    tree=groups[key]=bpy.data.node_groups.new('Contact • floor','GeometryNodeTree')
    obj.modifiers.new('Contact • floor','NODES').node_group=tree
    tree.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
    tree.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
    def node(kind,x,y):
        n=tree.nodes.new(kind)
        n.location=(x,y)
        return n
    def calc(operation,x,y,a,b):
        n=node('ShaderNodeMath',x,y)
        n.operation=operation
        for i,v in enumerate([a,b]):
            if isinstance(v,(float,int)):n.inputs[i].default_value=v
            else:tree.links.new(v,n.inputs[i])
        return n.outputs[0]
    src=node('NodeGroupInput',940,210)
    dst=node('NodeGroupOutput',1400,200)
    out_pos=node('GeometryNodeSetPosition',1170,210)
    tree.links.new(src.outputs[0],out_pos.inputs['Geometry'])
    tree.links.new(out_pos.outputs[0],dst.inputs[0])
    pos=node('GeometryNodeInputPosition',-1000,200)
    projection=node('ShaderNodeVectorMath',-800,200)
    projection.operation='DOT_PRODUCT'
    projection.inputs[1].default_value=up
    tree.links.new(pos.outputs[0],projection.inputs[0])
    z=calc('ADD',-600,200,projection.outputs['Value'],row[3])
    support=node('GeometryNodeObjectInfo',-970,-100)
    support.inputs['Object'].default_value=ground
    split=node('ShaderNodeSeparateXYZ',-680,-100)
    tree.links.new(support.outputs['Location'],split.inputs[0])
    dist=calc('SUBTRACT',-400,120,z,split.outputs['Z'])
    tree.links.new(calc('LESS_THAN',720,330,dist,.021),out_pos.inputs['Selection'])
    height=calc('MAXIMUM',0,90,calc('ADD',-200,90,dist,.014),0.)
    adjusted=calc('DIVIDE',400,90,calc('MULTIPLY',200,90,height,height),.070)
    delta=calc('SUBTRACT',800,65,calc('ADD',600,65,adjusted,.0035),dist)
    offset=node('ShaderNodeVectorMath',980,-30)
    offset.operation='SCALE'
    offset.inputs[0].default_value=up/up.length_squared
    tree.links.new(delta,offset.inputs['Scale'])
    tree.links.new(offset.outputs[0],out_pos.inputs['Offset'])
groups={}
bpy.context.view_layer.update()
for meshes in base.values():
    for mesh in meshes:
        floor_modifier(mesh)
frame=0
shots=[('last_time',[17,18.5,21,27,50,70]),('those_before',[11,13,15,18,25]),('lady_seraph',[17]),
       ('the_oath',[12,20,36]),('the_signal',[22,28]),('take_my_light',[16,22]),
       ('into_the_storm',[8]),('architect',[27]),('shatter',[7]),('anchor',[24]),('revive',[20,30])]
for film,ts in shots:
    samples=load_scene(film,prefix='final')
    for t in ts:
        frame+=1;scene.frame_set(frame)
        sample=samples[t]
        cast=[lyra,king] if film=='the_oath' else [hero,lyra,knight]
        shot=dict(zip(cast,sample['actors']))
        # Keep only the two principal actors in later rescue studies.
        if film=='last_time' and frame>1:shot.pop(knight,None)
        for a in actors:
            entry=shot.get(a)
            for o in base[a]:key_visible(o,bool(entry))
            if not entry:continue
            if a==knight:
                entry['data']['deform']={n.replace('mixamorig','mixamorig:'):m for n,m in entry['data']['deform'].items()}
            set_pose(a,entry)
            for b in a.pose.bones:
                b.keyframe_insert('location',group=b.name)
                b.keyframe_insert('rotation_quaternion',group=b.name)
                b.keyframe_insert('scale',group=b.name)
        weapon=sample.get('knightSword')
        key_visible(broadsword, bool(weapon and shot.get(knight)))
        if weapon:
            broadsword.matrix_world=matrix(weapon['matrix'])
            for prop in ('location','rotation_quaternion' if broadsword.rotation_mode=='QUATERNION' else 'rotation_euler','scale'):
                broadsword.keyframe_insert(prop)
        for part in blade.children:key_visible(part,bool(sample.get('blade')))
        if sample.get('blade'):
            blade.matrix_world=matrix(sample['blade']['matrix'])
            blade.keyframe_insert('location')
            blade.keyframe_insert('rotation_euler')
        ground.location.z=.123 if film=='those_before' else .003
        if film=='the_signal' and t>=27.29:ground.location.z=.01
        if film=='revive' and t>=24.83:ground.location.z=.011
        ground.keyframe_insert('location')
        scene.timeline_markers.new(f'{film} | {t}s',frame=frame)
scene.frame_end=frame
scene.frame_set(4)
scene.render.fps=1
bpy.ops.object.select_all(action='DESELECT')
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.overlay.show_floor=False
            view.overlay.show_extras=False
            view.shading.color_type='TEXTURE'
            view.shading.show_cavity=True
            view.region_3d.view_distance=3.2
            view.region_3d.view_location=(0,.68,.55)
            view.region_3d.view_rotation=Vector((2.4,3,-1.25)).to_track_quat('-Z','Y')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Chrono-Rift-Contact-Studies.blend'),compress=True)
print('Saved contact studies',frame)
