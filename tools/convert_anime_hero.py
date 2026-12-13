"""Convert a Tripo/Mixamo A-pose hero GLB to the canonical Chrono-Rift UE skeleton.

Run via Blender 5.2:
    blender.exe --background --python tools/convert_anime_hero.py -- \
        --input C:/path/to/Vanguard.glb \
        --ref public/assets/models/animations_arpg.glb \
        --output public/assets/models/heroes/hero_vanguard.glb
"""
import argparse
import os
import sys
import bpy
from mathutils import Matrix, Quaternion, Vector


MIXAMO_TO_UE = {
    'mixamorig:Hips': 'pelvis',
    'mixamorig:Spine': 'spine_01',
    'mixamorig:Spine1': 'spine_02',
    'mixamorig:Spine2': 'spine_03',
    'mixamorig:Neck': 'neck_01',
    'mixamorig:Head': 'Head',
    'mixamorig:LeftShoulder': 'clavicle_l',
    'mixamorig:LeftArm': 'upperarm_l',
    'mixamorig:LeftForeArm': 'lowerarm_l',
    'mixamorig:LeftHand': 'hand_l',
    'mixamorig:RightShoulder': 'clavicle_r',
    'mixamorig:RightArm': 'upperarm_r',
    'mixamorig:RightForeArm': 'lowerarm_r',
    'mixamorig:RightHand': 'hand_r',
    'mixamorig:LeftUpLeg': 'thigh_l',
    'mixamorig:LeftLeg': 'calf_l',
    'mixamorig:LeftFoot': 'foot_l',
    'mixamorig:LeftToeBase': 'ball_l',
    'mixamorig:RightUpLeg': 'thigh_r',
    'mixamorig:RightLeg': 'calf_r',
    'mixamorig:RightFoot': 'foot_r',
    'mixamorig:RightToeBase': 'ball_r',
}

FINGER_MAP = {
    'Index': 'index',
    'Middle': 'middle',
    'Ring': 'ring',
    'Pinky': 'pinky',
    'Thumb': 'thumb',
}
for side_mx, side_ue in (('Left', 'l'), ('Right', 'r')):
    for f_mx, f_ue in FINGER_MAP.items():
        for idx in (1, 2, 3):
            MIXAMO_TO_UE[f'mixamorig:{side_mx}Hand{f_mx}{idx}'] = f'{f_ue}_0{idx}_{side_ue}'


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser(description='Convert Tripo Mixamo hero GLB to Chrono-Rift UE rig.')
    p.add_argument('--input', required=True, help='Source Mixamo-rigged hero GLB')
    p.add_argument('--ref', required=True, help='Reference animations_arpg.glb')
    p.add_argument('--output', required=True, help='Destination UE-rigged hero GLB')
    p.add_argument('--target-pelvis-z', type=float, default=0.945, help='Target pelvis height above ground (m)')
    p.add_argument('--tex-size', type=int, default=1024, help='Max texture dimension (px)')
    p.add_argument('--normal-strength', type=float, default=1.0, help='Principled normal map strength')
    p.add_argument('--tuck-left-flap', action='store_true', help='Rotate disconnected left-side back cape flap islands inward behind the back')
    p.add_argument('--preview-dir', default='', help='Optional directory for animation sanity check logs')
    return p.parse_args(argv)


def extract_ue_reference(ref_path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=ref_path)
    ue_arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    ue_mat3, ue_y, ue_z, ue_dir = {}, {}, {}, {}
    for b in ue_arm.data.bones:
        m3 = (ue_arm.matrix_world @ b.matrix_local).to_3x3().normalized()
        hl = ue_arm.matrix_world @ b.head_local
        tl = ue_arm.matrix_world @ b.tail_local
        ue_mat3[b.name] = m3
        ue_y[b.name] = (m3 @ Vector((0.0, 1.0, 0.0))).normalized()
        ue_z[b.name] = (m3 @ Vector((0.0, 0.0, 1.0))).normalized()
        ue_dir[b.name] = (tl - hl).normalized()
    ue_root_head = ue_arm.matrix_world @ ue_arm.data.bones['root'].head_local
    ue_root_tail = ue_arm.matrix_world @ ue_arm.data.bones['root'].tail_local
    ue_pelvis_y = (ue_arm.matrix_world @ ue_arm.data.bones['pelvis'].head_local).y
    return {
        'mat3': ue_mat3,
        'y': ue_y,
        'z': ue_z,
        'dir': ue_dir,
        'root_head': ue_root_head,
        'root_tail': ue_root_tail,
        'pelvis_y': ue_pelvis_y,
    }


def world_mesh_z_bounds(mesh_obj):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = mesh_obj.evaluated_get(dg)
    me = ev.to_mesh()
    mw = ev.matrix_world
    zs = [(mw @ v.co).z for v in me.vertices]
    ev.to_mesh_clear()
    return (min(zs), max(zs)) if zs else (0.0, 0.0)


def world_mesh_bounds(mesh_obj):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = mesh_obj.evaluated_get(dg)
    me = ev.to_mesh()
    mw = ev.matrix_world
    pts = [mw @ v.co for v in me.vertices]
    ev.to_mesh_clear()
    xs = [p.x for p in pts]
    ys = [p.y for p in pts]
    zs = [p.z for p in pts]
    return (min(xs), max(xs)), (min(ys), max(ys)), (min(zs), max(zs))


def seg_dist(p, a, b):
    ab = b - a
    l2 = ab.length_squared
    if l2 < 1e-8:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / l2))
    return (p - (a + ab * t)).length


def tuck_side_cape_islands(mesh):
    """Rotate disconnected left-side back cape flap islands cleanly behind the center back."""
    import math
    import bmesh
    from mathutils.kdtree import KDTree

    mw = mesh.matrix_world
    mw_inv = mw.inverted()
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.002)
    bm.verts.ensure_lookup_table()

    visited = set()
    flap_pts = []
    for v in bm.verts:
        if v.index in visited:
            continue
        st = [v]
        comp = []
        visited.add(v.index)
        while st:
            cur = st.pop()
            comp.append(cur)
            for e in cur.link_edges:
                o = e.other_vert(cur)
                if o.index not in visited:
                    visited.add(o.index)
                    st.append(o)
        if len(comp) < 500:
            pts = [mw @ x.co for x in comp]
            if any(p.x > 0.28 and p.y > 0.16 and p.z < 0.90 for p in pts):
                flap_pts.extend(pts)
    bm.free()

    if not flap_pts:
        print('tuck_side_cape_islands: no side flap islands matched')
        return

    kd = KDTree(len(flap_pts))
    for i, pt in enumerate(flap_pts):
        kd.insert(pt, i)
    kd.balance()

    matched = []
    for v in mesh.data.vertices:
        wp = mw @ v.co
        _, _, dist = kd.find(wp)
        if dist < 0.003:
            matched.append((v, wp))

    assert 0 < len(matched) <= 800, f'Unexpected flap vertex match count: {len(matched)}'

    pre_xs = [p.x for _, p in matched]
    pre_ys = [p.y for _, p in matched]
    pre_zs = [p.z for _, p in matched]

    piv = Vector((0.18, 0.20, 1.32))
    rot = Matrix.Rotation(math.radians(24.0), 3, 'Y')
    for v, p in matched:
        np = piv + rot @ (p - piv)
        t_low = max(0.0, min(1.0, (1.12 - np.z) / 0.24))
        np.y += 0.045 * t_low
        if np.y > 0.31:
            np.y = 0.31 + (np.y - 0.31) * 0.35
        v.co = mw_inv @ np

    mesh.data.update()
    post_pts = [mw @ v.co for v, _ in matched]
    print(
        f'Tucked {len(matched)} side-flap vertices: '
        f'X=[{min(pre_xs):+.3f},{max(pre_xs):+.3f}]->[{min(p.x for p in post_pts):+.3f},{max(p.x for p in post_pts):+.3f}] '
        f'Y=[{min(pre_ys):+.3f},{max(pre_ys):+.3f}]->[{min(p.y for p in post_pts):+.3f},{max(p.y for p in post_pts):+.3f}] '
        f'Z=[{min(pre_zs):+.3f},{max(pre_zs):+.3f}]->[{min(p.z for p in post_pts):+.3f},{max(p.z for p in post_pts):+.3f}]'
    )


def cleanup_arm_weight_spillover(arm, mesh):
    """Strip Tripo auto-rigger arm/hand/finger/head weights that spilled onto distant cape/torso/leg verts."""
    arm_mw = arm.matrix_world
    mesh_mw = mesh.matrix_world
    vgs = mesh.vertex_groups

    def get_vg(name):
        return vgs.get(name) or vgs.new(name=name)

    torso_names = ('mixamorig:Hips', 'mixamorig:Spine', 'mixamorig:Spine1', 'mixamorig:Spine2')
    torso_vgs = {n: get_vg(n) for n in torso_names}
    hips_pos = arm_mw @ arm.data.bones['mixamorig:Hips'].head_local
    hips_y = hips_pos.y
    hips_z = hips_pos.z
    spine_z = (arm_mw @ arm.data.bones['mixamorig:Spine'].head_local).z
    spine1_z = (arm_mw @ arm.data.bones['mixamorig:Spine1'].head_local).z
    spine2_z = (arm_mw @ arm.data.bones['mixamorig:Spine2'].head_local).z

    arm_segs = {}
    finger_keys = ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky')
    shoulder_bones = {'mixamorig:LeftShoulder', 'mixamorig:RightShoulder'}
    head_bones = {'mixamorig:Head', 'mixamorig:Neck'}
    calf_bones = {'mixamorig:LeftLeg', 'mixamorig:RightLeg'}
    for b in arm.data.bones:
        n = b.name
        if n in ('mixamorig:LeftArm', 'mixamorig:RightArm',
                 'mixamorig:LeftForeArm', 'mixamorig:RightForeArm',
                 'mixamorig:LeftHand', 'mixamorig:RightHand') or any(k in n for k in finger_keys):
            arm_segs[n] = (arm_mw @ b.head_local, arm_mw @ b.tail_local)

    vg_idx_to_name = {vg.index: vg.name for vg in vgs}
    cleaned = 0

    for v in mesh.data.vertices:
        p = mesh_mw @ v.co
        is_back_cape = (p.y > hips_y + 0.12) and (p.z < 1.38)
        is_lower_cape = (p.y > hips_y + 0.14) and (p.z > 0.30)
        # Snapshot vertex group weights before mutating via vgroup API
        orig_weights = [(vg_idx_to_name[g.group], g.weight) for g in v.groups if g.group in vg_idx_to_name]
        removed_w = 0.0
        new_weights = {}
        to_remove = []

        for bn, w in orig_weights:
            if w <= 0.0:
                continue
            if bn in calf_bones and is_lower_cape:
                removed_w += w
                to_remove.append(bn)
                continue
            if bn in shoulder_bones and is_back_cape:
                removed_w += w
                to_remove.append(bn)
                continue
            if bn in head_bones and (p.y > hips_y + 0.06) and (p.z < 1.28):
                if p.z <= 1.04:
                    keep = 0.0
                else:
                    keep = (p.z - 1.04) / (1.28 - 1.04)
                kept_w = w * keep
                delta = w - kept_w
                if delta > 0.0:
                    removed_w += delta
                if kept_w >= 1e-4:
                    new_weights[bn] = new_weights.get(bn, 0.0) + kept_w
                else:
                    to_remove.append(bn)
                continue
            if bn not in arm_segs:
                new_weights[bn] = new_weights.get(bn, 0.0) + w
                continue
            if is_back_cape:
                keep = 0.0
            else:
                a, b = arm_segs[bn]
                d = seg_dist(p, a, b)
                if any(k in bn for k in finger_keys):
                    d0, d1 = 0.10, 0.14
                    keep = 1.0 if d <= d0 else (0.0 if d >= d1 else 1.0 - (d - d0) / (d1 - d0))
                elif bn in ('mixamorig:LeftHand', 'mixamorig:RightHand'):
                    d0, d1 = 0.11, 0.15
                    keep = 1.0 if d <= d0 else (0.0 if d >= d1 else 1.0 - (d - d0) / (d1 - d0))
                elif bn in ('mixamorig:LeftForeArm', 'mixamorig:RightForeArm'):
                    d0, d1 = 0.13, 0.19
                    keep = 1.0 if d <= d0 else (0.0 if d >= d1 else 1.0 - (d - d0) / (d1 - d0))
                else:  # UpperArm
                    if p.z < hips_z - 0.08:
                        keep = 0.0
                    else:
                        d0, d1 = 0.17, 0.25
                        keep = 1.0 if d <= d0 else (0.0 if d >= d1 else 1.0 - (d - d0) / (d1 - d0))

            kept_w = w * keep
            delta = w - kept_w
            if delta > 0.0:
                removed_w += delta
            if kept_w >= 1e-4:
                new_weights[bn] = new_weights.get(bn, 0.0) + kept_w
            else:
                to_remove.append(bn)

        if removed_w <= 1e-4:
            continue

        cleaned += 1
        if p.z >= spine2_z - 0.04:
            tgt_bn = 'mixamorig:Spine2'
        elif p.z >= spine1_z - 0.04:
            tgt_bn = 'mixamorig:Spine1'
        elif p.z >= spine_z - 0.04:
            tgt_bn = 'mixamorig:Spine'
        else:
            tgt_bn = 'mixamorig:Hips'
        new_weights[tgt_bn] = new_weights.get(tgt_bn, 0.0) + removed_w

        total = sum(new_weights.values())
        if total > 1e-6:
            for bn, nw in new_weights.items():
                vgs[bn].add([v.index], nw / total, 'REPLACE')
        for bn in to_remove:
            if bn not in new_weights:
                vgs[bn].remove([v.index])

    print(f'Cleaned arm/finger weight spillover on {cleaned} vertices')


def align_pose_bone_dir(arm, bname, target_dir, blend=1.0):
    bpy.context.view_layer.update()
    pb = arm.pose.bones.get(bname)
    if not pb:
        return
    cur_dir = (pb.tail - pb.head).normalized()
    tdir = target_dir.normalized()
    if cur_dir.length < 1e-5 or tdir.length < 1e-5:
        return
    q_delta = cur_dir.rotation_difference(tdir)
    if blend < 1.0:
        q_delta = Quaternion((1.0, 0.0, 0.0, 0.0)).slerp(q_delta, blend)
    pivot = pb.head.copy()
    rot4 = q_delta.to_matrix().to_4x4()
    pb.matrix = Matrix.Translation(pivot) @ rot4 @ Matrix.Translation(-pivot) @ pb.matrix
    bpy.context.view_layer.update()


def rotate_pose_bone_around_world_axis(arm, bname, axis, angle_rad):
    bpy.context.view_layer.update()
    pb = arm.pose.bones.get(bname)
    if not pb or abs(angle_rad) < 1e-5:
        return
    pivot = pb.head.copy()
    q_delta = Quaternion(axis.normalized(), angle_rad)
    pb.matrix = Matrix.Translation(pivot) @ q_delta.to_matrix().to_4x4() @ Matrix.Translation(-pivot) @ pb.matrix
    bpy.context.view_layer.update()


def orient_palm_down(arm, side_mx, sign_x):
    """Ensure fingers spread along horizontal forward-back and palm faces -Z (down) in T-pose."""
    bpy.context.view_layer.update()
    pb_hand = arm.pose.bones.get(f'mixamorig:{side_mx}Hand')
    pb_idx = arm.pose.bones.get(f'mixamorig:{side_mx}HandIndex1')
    pb_pnk = arm.pose.bones.get(f'mixamorig:{side_mx}HandPinky1')
    pb_mid = arm.pose.bones.get(f'mixamorig:{side_mx}HandMiddle1')
    if not (pb_hand and pb_idx and pb_pnk):
        return
    fwd_axis = Vector((0.0, -1.0, 0.0))  # In Blender, -Y is character forward (+Z in glTF)
    wrist_out = ((pb_mid.head - pb_hand.head) if pb_mid else (pb_hand.tail - pb_hand.head)).normalized()
    # Across knuckles from Pinky to Index should align toward -Y (thumb/index side forward)
    knuckle = (pb_idx.head - pb_pnk.head)
    # Remove component along arm axis
    axis_x = Vector((sign_x, 0.0, 0.0))
    k_perp = knuckle - axis_x * knuckle.dot(axis_x)
    if k_perp.length < 1e-5:
        return
    k_perp.normalize()
    q_twist = k_perp.rotation_difference(fwd_axis)
    # Extract twist angle around +X / arm axis
    pivot = pb_hand.head.copy()
    twist_axis = wrist_out if wrist_out.length > 1e-5 else axis_x
    dot_a = max(-1.0, min(1.0, k_perp.dot(fwd_axis)))
    cross = k_perp.cross(fwd_axis)
    ang = twist_axis.dot(cross)
    import math
    ang_rad = math.atan2(ang, dot_a)
    print(f'  [{side_mx}Hand] pre-twist knuckle->fwd angle={math.degrees(ang_rad):+.1f} deg')
    if abs(math.degrees(ang_rad)) > 15.0:
        # Apply 65% to Hand and 35% to ForeArm for natural twist distribution
        fore_name = f'mixamorig:{side_mx}ForeArm'
        rotate_pose_bone_around_world_axis(arm, fore_name, axis_x * sign_x, (ang_rad if sign_x > 0 else -ang_rad) * 0.35)
        bpy.context.view_layer.update()
        # Recompute remaining twist on Hand
        knuckle = (arm.pose.bones[f'mixamorig:{side_mx}HandIndex1'].head - arm.pose.bones[f'mixamorig:{side_mx}HandPinky1'].head)
        k_perp = (knuckle - axis_x * knuckle.dot(axis_x)).normalized()
        dot_a = max(-1.0, min(1.0, k_perp.dot(fwd_axis)))
        ang_rad = math.atan2(axis_x.dot(k_perp.cross(fwd_axis)), dot_a)
        rotate_pose_bone_around_world_axis(arm, f'mixamorig:{side_mx}Hand', axis_x, ang_rad)
        bpy.context.view_layer.update()
        knuckle2 = (arm.pose.bones[f'mixamorig:{side_mx}HandIndex1'].head - arm.pose.bones[f'mixamorig:{side_mx}HandPinky1'].head)
        k2 = (knuckle2 - axis_x * knuckle2.dot(axis_x)).normalized()
        print(f'  [{side_mx}Hand] post-twist dot(fwd)={k2.dot(fwd_axis):+.3f}')


def clean_and_resize_materials(mesh_obj, tex_size, normal_strength):
    seen_imgs = set()
    for mat in mesh_obj.data.materials:
        if not mat or not getattr(mat, 'node_tree', None):
            continue
        nt = mat.node_tree
        for n in nt.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                for inp_name in ('Transmission Weight', 'Transmission', 'Coat Weight', 'Clearcoat',
                                 'Sheen Weight', 'Sheen', 'Emission Strength', 'Subsurface Weight'):
                    if inp_name in n.inputs:
                        n.inputs[inp_name].default_value = 0.0
            elif n.type == 'NORMAL_MAP':
                if 'Strength' in n.inputs:
                    n.inputs['Strength'].default_value = normal_strength
            elif n.type == 'TEX_IMAGE' and n.image and n.image.name not in seen_imgs:
                img = n.image
                seen_imgs.add(img.name)
                w, h = img.size[0], img.size[1]
                if max(w, h) > tex_size:
                    scale = tex_size / float(max(w, h))
                    nw = max(1, int(round(w * scale)))
                    nh = max(1, int(round(h * scale)))
                    print(f'  Resizing image {img.name}: {w}x{h} -> {nw}x{nh}')
                    img.scale(nw, nh)
                img.pack()


def sanity_check_exported(out_path, ref_path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=out_path)
    hero_arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    hero_mesh = next(o for o in bpy.data.objects if o.type == 'MESH')
    bpy.ops.import_scene.gltf(filepath=ref_path)
    print('=== EXPORT SANITY CHECK ===')
    for aname in ('Idle_Shield_Loop', 'Jog_Fwd_Loop', 'Sword_Regular_A'):
        act = bpy.data.actions.get(aname)
        if not act:
            continue
        hero_arm.animation_data_create()
        hero_arm.animation_data.action = act
        if getattr(act, 'slots', None) and len(act.slots) > 0:
            slot = next((s for s in act.slots if s.target_id_type == 'OBJECT'), act.slots[0])
            hero_arm.animation_data.action_slot = slot
        f_mid = int((act.frame_range[0] + act.frame_range[1]) * 0.5)
        bpy.context.scene.frame_set(f_mid)
        bx, by, bz = world_mesh_bounds(hero_mesh)
        hl = (hero_arm.matrix_world @ hero_arm.pose.bones['hand_l'].head)
        hr = (hero_arm.matrix_world @ hero_arm.pose.bones['hand_r'].head)
        print(f'  Anim {aname:18s} f={f_mid:2d} meshZ=[{bz[0]:+.3f},{bz[1]:+.3f}] handL=({hl.x:+.2f},{hl.y:+.2f},{hl.z:+.2f}) handR=({hr.x:+.2f},{hr.y:+.2f},{hr.z:+.2f})')


def main():
    args = parse_args()
    ue = extract_ue_reference(args.ref)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=args.input)

    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name != 'Icosphere']
    assert arm is not None, 'No ARMATURE found in input GLB'
    assert len(meshes) == 1, f'Expected 1 hero mesh, got {len(meshes)}: {[m.name for m in meshes]}'
    mesh = meshes[0]

    print(f'Input mesh {mesh.name}: verts={len(mesh.data.vertices)}, polys={len(mesh.data.polygons)}')

    # Unparent cleanly preserving world matrices, remove helper empties / icospheres
    arm_mw = arm.matrix_world.copy()
    mesh_mw = mesh.matrix_world.copy()
    arm.parent = None
    mesh.parent = None
    arm.matrix_world = arm_mw
    mesh.matrix_world = mesh_mw
    for obj in list(bpy.data.objects):
        if obj not in (arm, mesh):
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.context.view_layer.update()

    # Step 3: Normalize scale & pivot in A-pose
    min_z, max_z = world_mesh_z_bounds(mesh)
    hips_w = arm.matrix_world @ arm.data.bones['mixamorig:Hips'].head_local
    scale_factor = args.target_pelvis_z / max(0.05, hips_w.z - min_z)
    print(f'Pre-scale meshZ=[{min_z:.3f},{max_z:.3f}], hipsZ={hips_w.z:.3f}, S={scale_factor:.4f}')

    for obj in (arm, mesh):
        obj.location *= scale_factor
        obj.scale *= scale_factor
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    min_z, max_z = world_mesh_z_bounds(mesh)
    hips_w = arm.matrix_world @ arm.data.bones['mixamorig:Hips'].head_local
    shift = Vector((-hips_w.x, ue['pelvis_y'] - hips_w.y, -min_z))
    arm.location += shift
    mesh.location += shift
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    min_z, max_z = world_mesh_z_bounds(mesh)
    hips_w = arm.matrix_world @ arm.data.bones['mixamorig:Hips'].head_local
    print(f'Normalized meshZ=[{min_z:.3f},{max_z:.3f}], hips=({hips_w.x:+.3f},{hips_w.y:+.3f},{hips_w.z:+.3f})')

    # Verify facing -Y in Blender (+Z in glTF): LeftArm should be at +X, Foot tail points toward -Y
    la_x = (arm.matrix_world @ arm.data.bones['mixamorig:LeftArm'].head_local).x
    lf_dir = (arm.data.bones['mixamorig:LeftFoot'].tail_local - arm.data.bones['mixamorig:LeftFoot'].head_local)
    assert la_x > 0.05, f'Unexpected LeftArm X={la_x:.3f}; check facing direction'
    assert lf_dir.y < -0.01, f'Unexpected LeftFoot Y dir={lf_dir.y:.3f}; check facing direction'

    if args.tuck_left_flap:
        tuck_side_cape_islands(mesh)

    cleanup_arm_weight_spillover(arm, mesh)

    # Step 4: Pose A-pose -> Canonical T-pose
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')
    bpy.context.view_layer.update()

    # Save pre-pose foot world 3x3 orientations so soles stay horizontal after leg straightening
    foot_orig_rot = {}
    for fn in ('mixamorig:LeftFoot', 'mixamorig:RightFoot'):
        pb = arm.pose.bones[fn]
        foot_orig_rot[fn] = pb.matrix.to_3x3().normalized()

    align_pose_bone_dir(arm, 'mixamorig:LeftShoulder', Vector((1.0, 0.0, 0.0)), blend=0.45)
    align_pose_bone_dir(arm, 'mixamorig:RightShoulder', Vector((-1.0, 0.0, 0.0)), blend=0.45)
    align_pose_bone_dir(arm, 'mixamorig:LeftArm', Vector((1.0, 0.0, 0.0)), blend=1.0)
    align_pose_bone_dir(arm, 'mixamorig:RightArm', Vector((-1.0, 0.0, 0.0)), blend=1.0)
    align_pose_bone_dir(arm, 'mixamorig:LeftForeArm', Vector((1.0, 0.0, 0.0)), blend=1.0)
    align_pose_bone_dir(arm, 'mixamorig:RightForeArm', Vector((-1.0, 0.0, 0.0)), blend=1.0)
    align_pose_bone_dir(arm, 'mixamorig:LeftHand', Vector((1.0, 0.0, 0.0)), blend=1.0)
    align_pose_bone_dir(arm, 'mixamorig:RightHand', Vector((-1.0, 0.0, 0.0)), blend=1.0)

    orient_palm_down(arm, 'Left', +1.0)
    orient_palm_down(arm, 'Right', -1.0)

    align_pose_bone_dir(arm, 'mixamorig:LeftUpLeg', ue['dir']['thigh_l'], blend=1.0)
    align_pose_bone_dir(arm, 'mixamorig:LeftLeg', ue['dir']['calf_l'], blend=1.0)
    align_pose_bone_dir(arm, 'mixamorig:RightUpLeg', ue['dir']['thigh_r'], blend=1.0)
    align_pose_bone_dir(arm, 'mixamorig:RightLeg', ue['dir']['calf_r'], blend=1.0)

    bpy.context.view_layer.update()
    for fn, r3 in foot_orig_rot.items():
        pb = arm.pose.bones[fn]
        m = r3.to_4x4()
        m.translation = pb.head.copy()
        pb.matrix = m
        bpy.context.view_layer.update()

    # Volume-preserving bake onto mesh + armature rest pose
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    arm_mod = next((m for m in mesh.modifiers if m.type == 'ARMATURE'), None)
    assert arm_mod is not None, 'Input mesh has no ARMATURE modifier'
    arm_mod.use_deform_preserve_volume = True
    bpy.ops.object.modifier_apply(modifier=arm_mod.name)

    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode='OBJECT')

    min_z2, max_z2 = world_mesh_z_bounds(mesh)
    if abs(min_z2) > 0.002:
        arm.location.z -= min_z2
        mesh.location.z -= min_z2
        bpy.ops.object.select_all(action='DESELECT')
        arm.select_set(True)
        mesh.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
        min_z2, max_z2 = world_mesh_z_bounds(mesh)
    print(f'T-pose baked meshZ=[{min_z2:.3f},{max_z2:.3f}]')

    # Prune extra unmapped end bones (e.g., mixamorig:LeftToe_End in Arcanist/Ranger)
    extra_bones = [b.name for b in arm.data.bones if b.name not in MIXAMO_TO_UE]
    if extra_bones:
        vgi = {vg.index: vg.name for vg in mesh.vertex_groups}
        for bn in extra_bones:
            vg = mesh.vertex_groups.get(bn)
            if vg:
                # Find nearest mapped ancestor bone in case any stray weight exists
                par = arm.data.bones[bn].parent
                while par and par.name not in MIXAMO_TO_UE:
                    par = par.parent
                tgt_vg = mesh.vertex_groups.get(par.name) if par else None
                for v in mesh.data.vertices:
                    for g in v.groups:
                        if g.group == vg.index and g.weight > 1e-4:
                            if tgt_vg:
                                tgt_vg.add([v.index], g.weight, 'ADD')
                mesh.vertex_groups.remove(vg)
        bpy.ops.object.select_all(action='DESELECT')
        arm.select_set(True)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode='EDIT')
        for bn in extra_bones:
            eb = arm.data.edit_bones.get(bn)
            if eb:
                arm.data.edit_bones.remove(eb)
        bpy.ops.object.mode_set(mode='OBJECT')
        print(f'Pruned extra unmapped bones: {extra_bones}')

    # Step 5: Rename vertex groups and bones 1-to-1, insert root, align to UE bone axes
    for vg in mesh.vertex_groups:
        if vg.name in MIXAMO_TO_UE:
            vg.name = MIXAMO_TO_UE[vg.name]

    for b in arm.data.bones:
        if b.name in MIXAMO_TO_UE:
            b.name = MIXAMO_TO_UE[b.name]

    bone_names = {b.name for b in arm.data.bones}
    for vg in mesh.vertex_groups:
        assert vg.name in bone_names, f'Unmatched vertex group after rename: {vg.name}'

    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')

    ebs = arm.data.edit_bones
    for eb in ebs:
        eb.use_connect = False

    root_eb = ebs.new('root')
    root_eb.head = ue['root_head'].copy()
    root_eb.tail = ue['root_tail'].copy()
    root_eb.use_connect = False
    ebs['pelvis'].parent = root_eb

    max_err = 0.0
    for eb in ebs:
        if eb.name not in ue['mat3']:
            continue
        blen = max(0.03, (eb.tail - eb.head).length)
        eb.tail = eb.head + ue['y'][eb.name] * blen
        eb.align_roll(ue['z'][eb.name])
        cur3 = eb.matrix.to_3x3().normalized()
        ref3 = ue['mat3'][eb.name]
        err = max(abs(cur3[r][c] - ref3[r][c]) for r in range(3) for c in range(3))
        max_err = max(max_err, err)
        assert err < 1e-3, f'Orientation alignment error on bone {eb.name}: {err}'

    print(f'Aligned {len(ebs)} UE bones (max matrix element error: {max_err:.2e})')
    bpy.ops.object.mode_set(mode='OBJECT')

    # Re-parent mesh cleanly & add standard LBS Armature modifier
    mesh.parent = arm
    mesh.matrix_parent_inverse = Matrix.Identity(4)
    new_mod = mesh.modifiers.new(name='Armature', type='ARMATURE')
    new_mod.object = arm
    new_mod.use_vertex_groups = True
    new_mod.use_deform_preserve_volume = False
    mesh.name = 'Anime_Hero_Body'
    arm.name = 'Armature'

    # Step 6: Cleanup materials & downscale textures
    clean_and_resize_materials(mesh, args.tex_size, args.normal_strength)

    # Step 7: Export GLB
    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=args.output,
        export_format='GLB',
        export_image_format='WEBP',
        export_image_quality=88,
        export_image_webp_fallback=False,
        use_selection=True,
        export_animations=False,
        export_skins=True,
        export_def_bones=False,
        export_apply=False,
        export_draco_mesh_compression_enable=False,
    )
    print(f'Exported GLB -> {args.output} ({os.path.getsize(args.output) / 1024.0:.1f} KB)')

    if args.preview_dir:
        sanity_check_exported(args.output, args.ref)


if __name__ == '__main__':
    main()
