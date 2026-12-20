"""Blender 5.x. Pose the filmed meshes from Three.js skin matrices, fit support
poses on the real geometry and bake small corrections for the film player.
Run after pose_probe.cjs. The source GLBs and the gameplay clips stay intact.
"""
from pathlib import Path
from math import radians
import json, sys, math
import bpy
from mathutils import Matrix, Vector, Quaternion
import numpy as np

here = Path(__file__).resolve().parent
out = here/'out'
assets = here.parents[1]/'public/assets/models'
to_z = Matrix.Rotation(math.pi/2,4,'X')
def matrix(flat):
    return to_z @ Matrix(np.array(flat).reshape((4,4)).T.tolist()) @ to_z.inverted()

def load_scene(name,cls='vanguard',prefix='before'):
    source = json.loads((out/f'{prefix}-{name}-{cls}.json').read_text())
    return {p['t']:p for p in source['poses']}

def rig(name):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=str(assets/(name+'.glb')),bone_heuristic='BLENDER')
    obj=next(o for o in bpy.context.selected_objects if o.type=='ARMATURE')
    for o in obj.children_recursive:
        if any(key in o.name for key in ('Ranger_Arrow','Ranger_Quiver','Scholar_Tome','Scholar_ScrollCase','Hair_Beard','Scholar_Circlet')):
            o.hide_render=True
            o.hide_set(True)
    return obj

def set_pose(arm,actor):
    deform=actor['data']['deform']
    rest={b.name:arm.matrix_world @ b.matrix_local for b in arm.data.bones}
    target={n:matrix(deform[n]) @ base for n,base in rest.items() if n in deform}
    for b in arm.pose.bones:
        if b.name not in target:continue
        base=rest[b.name]
        if b.parent and b.parent.name in target:
            p=b.parent.name
            b.matrix_basis=base.inverted() @ rest[p] @ target[p].inverted() @ target[b.name]
        else:
            b.matrix_basis=base.inverted() @ target[b.name]
    bpy.context.view_layer.update()

def vertices(arm):
    deps=bpy.context.evaluated_depsgraph_get()
    pts=[]
    for o in arm.children_recursive:
        if o.type!='MESH' or o.hide_render:continue
        ev=o.evaluated_get(deps)
        xyz=np.empty(len(ev.data.vertices)*3,dtype='f')
        ev.data.vertices.foreach_get('co',xyz)
        m=np.array(ev.matrix_world)
        pts.append(xyz.reshape((-1,3)) @ m[:3,:3].T + m[:3,3])
    return np.vstack(pts)

def bonespace(actor,name):
    return matrix(actor['data']['frames'][name])

def rotate(arm, key, axis, degrees):
    b=arm.pose.bones[key]
    mw=arm.matrix_world
    pivot=Matrix.Translation(mw@b.head)
    b.matrix=mw.inverted()@pivot@Matrix.Rotation(radians(degrees),4,axis)@pivot.inverted()@mw@b.matrix
    bpy.context.view_layer.update()

def hand(actor):
    # The hand axes on the two families of rigs agree, but the fingers
    # on the scanned heroes sit further from the wrist than Lyra's.
    frame=bonespace(actor,'hand_r')
    knuckle=bonespace(actor,'middle_01_r').translation
    span=(knuckle-frame.translation).length
    return round(span,4)

def plant(arm, actor, label, height=0):
    set_pose(arm,actor)
    axis=bonespace(actor,'root').col[0].xyz.normalized()
    # Keep the knee high enough to clear the leather while the instep
    # folds. Fit each shin separately because the idle has a stagger.
    fit=[]
    for side in ['l','r']:
        b=arm.pose.bones['calf_'+side]
        start=b.matrix_basis.copy()
        test=[]
        ankle=arm.pose.bones['foot_'+side]
        for ang in range(-20,18):
            b.matrix_basis=start
            bpy.context.view_layer.update()
            rotate(arm,b.name,axis,ang)
            v=vertices(arm)
            center=arm.matrix_world@ankle.head
            foot=v[np.linalg.norm(v-center[:],axis=1)<.28,2]
            knee=arm.matrix_world@b.head
            kneepad=min(v[np.linalg.norm(v-knee[:],axis=1)<.155,2])
            test.append((abs(min(foot)-kneepad)+.00015*abs(ang),ang))
        angle=min(test)[1]
        b.matrix_basis=start
        bpy.context.view_layer.update()
        rotate(arm,b.name,axis,angle)
        fit.append(angle)
    rise=round(float(height+.005-min(vertices(arm)[:,2])),4)
    print('Kneel',label,fit,rise,flush=True)
    return [rise,*fit]

def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    values={}
    for cls in ('vanguard','ranger','arcanist','berserker','lyra','malakor'):
        npc=cls in ('lyra','malakor')
        path={'lyra':'npcs/npc_ranger','malakor':'npcs/npc_scholar'}.get(cls,'heroes/hero_'+cls)
        arm=rig(path)
        if npc:
            rescue=load_scene('the_oath' if cls=='malakor' else 'last_time')
            contact=rescue[20 if cls=='malakor' else 27]['actors'][1]
            rise,shinL,shinR=plant(arm,contact,cls)
            stand=load_scene('lady_seraph')[17]['actors'][1] if cls=='lyra' else contact
            if cls=='lyra':pool=plant(arm,load_scene('those_before')[18]['actors'][1],'moonwell',.123)
        else:
            rescue=load_scene('last_time',cls)
            stand=rescue[2]['actors'][0]
        set_pose(arm,stand)
        h=round(float(.004-min(vertices(arm)[:,2])),4)
        values[cls]={'sole':h if cls!='malakor' else .043,'span':hand(stand)}
        if npc:
            values[cls]['kneel']=[rise,shinL,shinR]
        else:
            set_pose(arm,rescue[27]['actors'][0])
            v=vertices(arm)
            # Armor hems and capes can settle flat. Sample the back of
            # the pelvis separately from the lowest trail of the cloth.
            print('back',cls,np.round(np.quantile(v[:,2],[0,.01,.04,.08,.1,.12]),3))
        print('Contact',cls,values[cls],flush=True)
    values['pool']={**values['lyra'],'kneel':pool}
    (out/'contacts.json').write_text(json.dumps(values,indent=2))
def fit_knight():
    # The boss has a different Mixamo rig. Set the elbow/knee target
    # heights and roll his gauntlets flat, then save local bone rotations.
    arm=rig('bosses/giants/malakor_knight_lite')
    arm.animation_data_clear()
    actor=load_scene('last_time')[2]['actors'][2]
    actor['data']['deform']={n.replace('mixamorig','mixamorig:'):m for n,m in actor['data']['deform'].items()}
    for m in actor['data']['deform'].values():m[13]+=.22
    set_pose(arm,actor)
    bpy.context.view_layer.update()
    print('before',vertices(arm)[:,2].min(),arm.matrix_world@arm.pose.bones['mixamorig:LeftHand'].head)
    basis=Matrix.Rotation(-2.5,3,'Z') @ Matrix.Rotation(math.pi*.5,3,'X')
    changes=[]
    for name,child,z in [('LeftArm','LeftForeArm',.212),('LeftForeArm','LeftHand',.166),
                         ('LeftHand','LeftHandMiddle3',.087),
                         ('RightArm','RightForeArm',.326),('RightForeArm','RightHand',.159),
                         ('RightHand','RightHandMiddle3',.089),
                         ('RightUpLeg','RightLeg',.153),('RightLeg','RightFoot',.277)]:
        parent=arm.pose.bones['mixamorig:'+name]
        o=arm.matrix_world@parent.head
        old=arm.matrix_world@arm.pose.bones['mixamorig:'+child].head-o
        dir=old.copy();dir.z=0
        dy=z-o.z
        aim=dir.normalized()*math.sqrt(max(0,old.length_squared-dy*dy))
        aim.z=dy
        q=old.rotation_difference(aim)
        rotate(arm,parent.name,q.axis,math.degrees(q.angle))
        axis=basis.inverted()@q.axis
        changes.append([name,[round(axis[0],5),round(axis[2],5),round(-axis[1],5)],round(math.degrees(q.angle),3)])
        print(name,'target',z,'actual',round((arm.matrix_world@arm.pose.bones['mixamorig:'+child].head).z,4))
    verts=vertices(arm)
    print('floor',verts[verts[:,2].argmin()],np.quantile(verts[:,2],[0,.01,.05]))
    (out/'knight-pose.json').write_text(json.dumps(changes))
    return changes


if __name__=='__main__':
    if '--knight-only' not in sys.argv: setup()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    fit_knight()
