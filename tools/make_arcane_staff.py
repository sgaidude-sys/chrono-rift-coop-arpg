"""
Sculpt a stylized Astral Chrono Staff (`Staff_Arcane.glb`) in Blender 5.2.

Coordinates & orientation:
- Built directly at 1:1 meters (`targetLen = 1.60 m`, `scale = 1.0` in game).
- Blender `+Z` exports to glTF `+Y`, matching `Scythe.glb` and `Spear.glb`.
- Origin `(0, 0, 0)` is the right/left hand grip center along the shaft.
- Total span: `Z in [-0.55, +1.05]` (`1.60 m` total length).
"""

import argparse
import math
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    p = argparse.ArgumentParser()
    p.add_argument("--output", required=True, help="Output .glb path")
    return p.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, base_color, metallic=0.0, roughness=0.45,
                  emission_color=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = float(metallic)
    bsdf.inputs["Roughness"].default_value = float(roughness)
    if emission_color is not None and emission_strength > 0.0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = float(emission_strength)
    return mat


def add_bm_mesh(name, bm, mat, location=(0, 0, 0), rotation=(0, 0, 0)):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    bpy.context.collection.objects.link(obj)
    return obj


def make_lathe_z(name, profile_rz, segments, mat):
    """Create a surface of revolution around Z from [(r, z), ...] sorted bottom->top."""
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        if r <= 1e-5:
            v = bm.verts.new((0.0, 0.0, z))
            rings.append([v])
        else:
            ring = []
            for i in range(segments):
                ang = (2.0 * math.pi * i) / segments
                ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
            rings.append(ring)

    for idx in range(len(rings) - 1):
        r0 = rings[idx]
        r1 = rings[idx + 1]
        if len(r0) == 1 and len(r1) == segments:
            apex = r0[0]
            for i in range(segments):
                bm.faces.new((apex, r1[(i + 1) % segments], r1[i]))
        elif len(r0) == segments and len(r1) == 1:
            apex = r1[0]
            for i in range(segments):
                bm.faces.new((r0[i], r0[(i + 1) % segments], apex))
        elif len(r0) == segments and len(r1) == segments:
            for i in range(segments):
                ni = (i + 1) % segments
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    return add_bm_mesh(name, bm, mat)


def make_crescent_horns(name, mat, center_z=0.84, radius=0.142, thickness=0.015):
    """Build two symmetric gilded crescent horns curving in the X-Z plane."""
    bm = bmesh.new()
    steps = 22
    n_sides = 8
    for sign in (-1.0, 1.0):
        prev_ring = None
        for s in range(steps + 1):
            t = s / steps
            # Sweep from bottom-center (-80 deg) outward to +/-0.145m and upward (+48 deg)
            ang = -0.44 * math.pi + t * (0.86 * math.pi)
            cx = sign * radius * math.cos(ang) * 1.02
            cz = center_z + radius * math.sin(ang) * 1.05
            # Tangential direction
            tx = sign * (-math.sin(ang))
            tz = math.cos(ang)
            tvec = Vector((tx, 0.0, tz)).normalized()
            n_inplane = Vector((-tvec.z, 0.0, tvec.x)).normalized()
            n_depth = Vector((0.0, 1.0, 0.0))

            # Taper from collar base -> belly -> sharp horn tip
            profile_r = thickness * (0.85 + 0.45 * math.sin(math.pi * t)) * (1.0 - 0.72 * (t ** 2.1))
            if t > 0.96:
                profile_r *= 0.25

            ring = []
            for k in range(n_sides):
                phi = (2.0 * math.pi * k) / n_sides
                # Slightly flattened blade-like cross section (wider in X-Z, thinner in Y)
                off = n_inplane * (profile_r * 1.15 * math.cos(phi)) + n_depth * (profile_r * 0.72 * math.sin(phi))
                ring.append(bm.verts.new(Vector((cx, 0.0, cz)) + off))

            if prev_ring is not None:
                for k in range(n_sides):
                    nk = (k + 1) % n_sides
                    bm.faces.new((prev_ring[k], prev_ring[nk], ring[nk], ring[k]))
            else:
                bm.faces.new(list(reversed(ring)))
            prev_ring = ring
        if prev_ring is not None:
            bm.faces.new(prev_ring)
    return add_bm_mesh(name, bm, mat)


def make_torus_ring(name, mat, center, major_r, minor_r, euler_rot, major_seg=28, minor_seg=10):
    bm = bmesh.new()
    rings = []
    for i in range(major_seg):
        theta = (2.0 * math.pi * i) / major_seg
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(minor_seg):
            phi = (2.0 * math.pi * j) / minor_seg
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            ring.append(bm.verts.new((r * ct, r * st, minor_r * sp)))
        rings.append(ring)
    for i in range(major_seg):
        ni = (i + 1) % major_seg
        for j in range(minor_seg):
            nj = (j + 1) % minor_seg
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))
    return add_bm_mesh(name, bm, mat, location=center, rotation=euler_rot)


def make_crystal_bipyramid(name, mat, center_z, radius_xy, half_h_up, half_h_down, sides=6, twist=0.0):
    bm = bmesh.new()
    top = bm.verts.new((0.0, 0.0, center_z + half_h_up))
    bot = bm.verts.new((0.0, 0.0, center_z - half_h_down))
    upper_ring = []
    lower_ring = []
    z_mid_u = center_z + half_h_up * 0.28
    z_mid_d = center_z - half_h_down * 0.28
    for i in range(sides):
        a = twist + (2.0 * math.pi * i) / sides
        upper_ring.append(bm.verts.new((radius_xy * math.cos(a), radius_xy * math.sin(a), z_mid_u)))
        lower_ring.append(bm.verts.new((radius_xy * 0.94 * math.cos(a), radius_xy * 0.94 * math.sin(a), z_mid_d)))
    for i in range(sides):
        ni = (i + 1) % sides
        bm.faces.new((top, upper_ring[i], upper_ring[ni]))
        bm.faces.new((upper_ring[i], lower_ring[i], lower_ring[ni], upper_ring[ni]))
        bm.faces.new((lower_ring[i], bot, lower_ring[ni]))
    return add_bm_mesh(name, bm, mat)


def make_wing_finial(name, mat, side_sign, attach_x=0.125, attach_z=0.78):
    """Compact swept filigree winglet protruding cleanly at +/-X on the head."""
    bm = bmesh.new()
    pts = [
        (attach_x, -0.012, attach_z - 0.014),
        (attach_x + side_sign * 0.052, 0.0, attach_z + 0.048),
        (attach_x + side_sign * 0.022, 0.0, attach_z + 0.008),
        (attach_x, 0.012, attach_z - 0.014),
        (attach_x, 0.0, attach_z + 0.020),
    ]
    vs = [bm.verts.new(p) for p in pts]
    bm.faces.new((vs[0], vs[1], vs[4]))
    bm.faces.new((vs[3], vs[4], vs[1]))
    bm.faces.new((vs[0], vs[2], vs[1]))
    bm.faces.new((vs[3], vs[1], vs[2]))
    bm.faces.new((vs[0], vs[3], vs[2]))
    bm.faces.new((vs[0], vs[4], vs[3]))
    return add_bm_mesh(name, bm, mat)


def build_arcane_staff():
    clear_scene()

    mat_shaft = make_pbr_mat(
        "Arcane_Obsidian_Shaft",
        base_color=(0.08, 0.07, 0.16),
        metallic=0.25,
        roughness=0.38,
    )
    mat_grip = make_pbr_mat(
        "Arcane_Violet_Grip",
        base_color=(0.24, 0.12, 0.40),
        metallic=0.05,
        roughness=0.68,
    )
    mat_gold = make_pbr_mat(
        "Arcane_Royal_Gold",
        base_color=(0.90, 0.72, 0.28),
        metallic=0.88,
        roughness=0.24,
    )
    mat_crystal = make_pbr_mat(
        "Arcane_Chrono_Crystal",
        base_color=(0.45, 0.88, 1.00),
        metallic=0.08,
        roughness=0.12,
        emission_color=(0.42, 0.78, 1.00),
        emission_strength=2.6,
    )
    mat_violet_gem = make_pbr_mat(
        "Arcane_Violet_Gem",
        base_color=(0.68, 0.34, 1.00),
        metallic=0.08,
        roughness=0.15,
        emission_color=(0.65, 0.30, 1.00),
        emission_strength=1.9,
    )

    objs = []

    # 1. Main tapered obsidian-indigo shaft from buttcap collar (-0.43) to head socket (+0.70)
    shaft_profile = [
        (0.015, -0.43),
        (0.017, -0.22),
        (0.0185, -0.10),
        (0.0185,  0.12),
        (0.0195,  0.38),
        (0.022,   0.62),
        (0.025,   0.70),
    ]
    objs.append(make_lathe_z("Staff_Shaft", shaft_profile, 14, mat_shaft))

    # 2. Violet grip wrap centered cleanly around hand origin (0, 0, 0)
    grip_profile = [
        (0.0205, -0.115),
        (0.0228, -0.085),
        (0.0218, -0.045),
        (0.0230,  0.000),
        (0.0218,  0.045),
        (0.0228,  0.085),
        (0.0205,  0.115),
    ]
    objs.append(make_lathe_z("Staff_Grip", grip_profile, 14, mat_grip))

    # 3. Royal gold filigree collars (bottom ferrule, grip rings, upper head crown socket)
    gold_collars = [
        ("Collar_Butt", [
            (0.014, -0.49), (0.022, -0.46), (0.025, -0.435),
            (0.019, -0.41), (0.022, -0.39), (0.017, -0.375),
        ]),
        ("Collar_Grip_Low", [
            (0.018, -0.135), (0.026, -0.122), (0.024, -0.108), (0.019, -0.102),
        ]),
        ("Collar_Grip_High", [
            (0.019, 0.102), (0.024, 0.108), (0.026, 0.122), (0.018, 0.135),
        ]),
        ("Collar_Mid", [
            (0.019, 0.42), (0.026, 0.44), (0.028, 0.455), (0.025, 0.47), (0.020, 0.49),
        ]),
        ("Collar_HeadSocket", [
            (0.021, 0.635), (0.032, 0.665), (0.040, 0.695),
            (0.044, 0.720), (0.034, 0.742), (0.020, 0.755),
        ]),
    ]
    for cname, cprof in gold_collars:
        objs.append(make_lathe_z(cname, cprof, 16, mat_gold))

    # 4. Sculpted Astral Crescent horns cradling the chrono orb
    objs.append(make_crescent_horns("Head_Crescent", mat_gold, center_z=0.845, radius=0.145, thickness=0.0155))

    # 5. Decorative side wing finials
    objs.append(make_wing_finial("Wing_Finial_R", mat_gold, 1.0, attach_x=0.128, attach_z=0.80))
    objs.append(make_wing_finial("Wing_Finial_L", mat_gold, -1.0, attach_x=-0.128, attach_z=0.80))

    # 6. Top gilded star spire reaching exact +1.05 m cap
    spire_profile = [
        (0.014, 0.965),
        (0.020, 0.985),
        (0.008, 1.015),
        (0.0001, 1.050),
    ]
    objs.append(make_lathe_z("Top_Spire", spire_profile, 8, mat_gold))

    # 7. Glowing cyan-violet Chrono Crystal Core at Z=+0.865 and miniature astrolabe rings
    objs.append(make_crystal_bipyramid("Core_Crystal", mat_crystal, center_z=0.865,
                                       radius_xy=0.056, half_h_up=0.095, half_h_down=0.088, sides=6))
    objs.append(make_torus_ring("Astrolabe_Ring_A", mat_gold, (0.0, 0.0, 0.865),
                                major_r=0.096, minor_r=0.0065,
                                euler_rot=(math.radians(56), math.radians(24), 0.0)))
    objs.append(make_torus_ring("Astrolabe_Ring_B", mat_gold, (0.0, 0.0, 0.865),
                                major_r=0.078, minor_r=0.0052,
                                euler_rot=(math.radians(-48), math.radians(62), math.radians(15))))

    # 8. Bottom violet crystal tip reaching exact -0.55 m cap
    objs.append(make_crystal_bipyramid("Butt_Crystal", mat_violet_gem, center_z=-0.512,
                                       radius_xy=0.018, half_h_up=0.036, half_h_down=0.038, sides=6))

    # 9. Small shoulder accent gems flanking the head socket
    objs.append(make_crystal_bipyramid("Accent_Gem_F", mat_violet_gem, center_z=0.708,
                                       radius_xy=0.014, half_h_up=0.020, half_h_down=0.018, sides=4))
    for obj in objs:
        if obj.name == "Accent_Gem_F":
            obj.location = (0.0, 0.038, 0.0)
            obj2 = obj.copy()
            obj2.data = obj.data.copy()
            obj2.name = "Accent_Gem_B"
            obj2.location = (0.0, -0.038, 0.0)
            bpy.context.collection.objects.link(obj2)
            objs.append(obj2)
            break

    # Apply transforms and join into a single clean weapon mesh
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()

    staff = bpy.context.view_layer.objects.active
    staff.name = "Staff_Arcane"
    staff.data.name = "Staff_Arcane"

    zs = [v.co.z for v in staff.data.vertices]
    xs = [v.co.x for v in staff.data.vertices]
    ys = [v.co.y for v in staff.data.vertices]
    print(
        f"[make_arcane_staff] verts={len(staff.data.vertices)} tris={sum(max(0, len(p.vertices)-2) for p in staff.data.polygons)} "
        f"X=[{min(xs):.4f}, {max(xs):.4f}] Y=[{min(ys):.4f}, {max(ys):.4f}] "
        f"Z=[{min(zs):.4f}, {max(zs):.4f}] len={max(zs)-min(zs):.4f}"
    )
    return staff


def main():
    args = parse_args()
    build_arcane_staff()
    bpy.ops.export_scene.gltf(
        filepath=args.output,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=False,
    )
    print(f"[make_arcane_staff] Exported -> {args.output}")


if __name__ == "__main__":
    main()
