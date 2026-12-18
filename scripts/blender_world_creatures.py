"""Bake world enemies against the original 1255829 assets in Blender 5.2.
blender -b --factory-startup --python-exit-code 1 -P scripts/blender_world_creatures.py -- SOURCE DEST
Both roots contain monsters/qm/. Never feed the baked GLBs back into this script.
"""

import sys
from pathlib import Path
from math import sin, cos, pi
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from blender_characters import join, surface, painted
from blender_meadow_creatures import (
    Asset,
    Sculpt,
    POS,
    UV,
    J,
    W,
    COL,
    combine,
    curve_hide,
    ramp,
    material,
    project,
    prepare,
    eye,
)

# Linear pigments. Bone and horn tips read against silhouettes in the dark.
bone = [0.648, 0.469, 0.267]
iron = [0.046, 0.051, 0.097]
brass = [0.502, 0.243, 0.057]
coal = [0.018, 0.011, 0.031]
frost = [0.307, 0.635, 0.917]
carmine = [0.229, 0.018, 0.038]
jade = [0.027, 0.197, 0.15]
hide = [0.109, 0.041, 0.029]


def islands(part):
    a, f = part
    _, weld = np.unique(a[POS].round(5), axis=0, return_inverse=True)
    weld = weld.ravel()
    pairs = weld[f].reshape(-1, 3)
    parent = np.arange(weld.max() + 1)
    while True:
        prev = parent.copy()
        np.minimum.at(parent, pairs, parent[pairs].min(1)[:, None])
        parent = parent[parent]
        if np.array_equal(parent, prev):
            break
    label = parent[weld]
    for key in np.unique(label):
        yield label == key


def paired(tool, joint, rings, color, tip, sides=7, aspect=1.0):
    for sign in (-1, 1):
        tool.sweep(
            joint,
            [(sign * x, y, z, r) for x, y, z, r in rings],
            color,
            sides,
            aspect,
            tip,
        )


def lens(tool, joint, center, angle, radius, iris, skin, round_pupil=False):
    start = len(tool.points)
    eye(tool, joint, center, angle, radius, False, sides=14)
    for i in range(start, len(tool.points)):
        ring = (i - start) // 14
        if round_pupil and ring in (8, 9):
            # Broaden the aperture along the eye tangent for birds and mammals.
            dx = (
                radius
                * (0.109 if ring == 8 else 0.134)
                * cos(2 * pi * (i - start) / 14)
            )
            px, py, pz = tool.points[i]
            tool.points[i] = (px + dx * cos(angle), py, pz - dx * sin(angle))
        if ring < 4:
            tool.shades[i] = np.array(skin) * (0.45, 0.86, 1.4, 0.58)[ring]
        if 6 <= ring <= 8:
            tool.shades[i] = np.array(iris) * (0.36, 0.86, 1.35)[ring - 6]


def compact(part):
    # UVs for narrow blades, where per-face charts would duplicate most vertices.
    a, f = part
    x, y, z = a[POS].T
    a[UV] = np.column_stack([x + 0.52 * z, y - 0.72 * z])
    return a, f


def pack(asset, groups):
    # Store repeating UVs as normalized uint16 and restore tiling in Three's map transform.
    arrays = [a[UV] for group in groups for _, parts in group for a, _ in parts]
    uv = np.vstack(arrays)
    origin = np.floor(uv.min(axis=0))
    repeat = np.ceil(uv.max(axis=0)) - origin
    for arr in arrays:
        arr[:] = (arr - origin) / repeat
    mat = asset.doc["materials"][0]
    for tex in [mat["pbrMetallicRoughness"]["baseColorTexture"], mat["normalTexture"]]:
        tex["extensions"] = {"KHR_texture_transform": dict(scale=repeat.tolist())}
    asset.doc.setdefault("extensionsUsed", []).append("KHR_texture_transform")
    return groups


def bake(asset, name, parts, relief, eyes, kind, freq=1.15):
    if relief.faces:
        parts.append(compact(relief.finish()))
    if eyes.faces:
        detail = eyes.finish()
        detail[0][UV] = np.zeros((len(eyes.points), 2), "f")
        parts.append(detail)
    # Use a cooler shadow and avoid bleaching the high values under ACES.
    for attrs, _ in parts:
        if eyes.faces and attrs is detail[0]:
            continue
        attrs[COL] *= [0.855, 0.864, 0.928]
    material(asset, kind, packed=True)
    mat = asset.doc["materials"][0]
    mat["name"] = name + " | " + kind
    mat["pbrMetallicRoughness"]["roughnessFactor"] = (
        0.38 if name == "more_slime" else 0.67
    )
    return pack(asset, combine(asset, 0, [(0, parts)]))


def forest(asset, name):
    parts = []
    detail, eyes = Sculpt(), Sculpt()
    if name == "basic_spider":
        for i, part in enumerate(asset.groups[0]):
            a, f = prepare(part)
            x, y, z = a[POS].T
            if i == 0:
                # Russet knee joints, herringbone warning marks on the abdomen.
                bands = ramp(0.4, 0.95, np.cos(y * 16 + z * 2)) * ramp(
                    0.68, 1.1, abs(x)
                )
                marks = (
                    ramp(0.35, 0.8, np.cos(z * 13 - abs(x) * 6))
                    * ramp(0.9, 1.45, y)
                    * ramp(-0.9, -1.3, z)
                )
                a[COL] *= iron + np.outer(bands + marks, [0.29, 0.087, 0.009])
            else:
                a[COL] = np.tile([0.66, 0.054, 0.008], (len(x), 1))
            parts.append(project((a, f), 1.25))
        for i in range(4):
            z = -1.06 - 0.335 * i
            y = 1.54 - 0.095 * (i - 1.5) ** 2
            paired(
                detail,
                6,
                [
                    (0.31, y - 0.17, z, 0.12),
                    (0.43, y + 0.08, z - 0.1, 0.085),
                    (0.56, y + 0.23, z - 0.24, 0.005),
                ],
                coal,
                brass,
            )
        paired(
            detail,
            41,
            [
                (0.22, 0.63, 0.42, 0.12),
                (0.29, 0.5, 0.74, 0.085),
                (0.22, 0.27, 0.81, 0.05),
                (0.1, 0.2, 0.74, 0.004),
            ],
            coal,
            bone,
        )
        for j, x, y, z in [
            (8, 1.03, 1.26, -1.05),
            (16, 1.1, 1.25, 1.2),
            (24, 1.46, 1.67, -0.48),
            (32, 1.39, 1.9, 0.64),
        ]:
            for s in (-1, 1):
                joint = j if s == 1 else j + 4
                # Select the corresponding knee on the correct side of the rig.
                a = asset.groups[0][0][0]
                if np.mean(a[POS][a[J][:, 0] == joint, 0]) * s < 0:
                    joint = j + 4 if s == 1 else j
                detail.sweep(
                    joint,
                    [
                        (s * x, y - 0.14, z, 0.08),
                        (s * x, y, z, 0.124),
                        (s * (x + 0.15), y + 0.23, z - 0.045, 0.003),
                    ],
                    iron,
                    tip=brass,
                )
        return bake(asset, name, parts, detail, eyes, "chitin")

    elite = name.endswith("angry")
    skin = [0.102, 0.037, 0.173] if elite else [0.016, 0.148, 0.093]
    for i, part in enumerate(asset.groups[0]):
        if i in (2, 3):
            continue
        a, f = prepare(part)
        x, y, z = a[POS].T
        a[COL] *= [
            skin,
            [0.35, 0.245, 0.111],
            None,
            None,
            [0.09, 0.012, 0.016],
            bone,
            carmine,
        ][i]
        if i == 6:
            a[COL][y > 2.9] = iron
        if i == 0:
            bands = ramp(0.15, 0.97, np.cos(16 * y + 4 * z - abs(x) * 9))
            a[COL] += np.outer(
                bands, [0.16, 0.063, 0.05] if elite else [0.089, 0.137, 0.019]
            )
        parts.append((a, f))
    # Refining the hide and ventral strip together keeps their common edges closed.
    parts = [project(curve_hide(join(parts[:2])), 1.22)] + [
        project(p, 1.0) for p in parts[2:]
    ]
    for s in (-1, 1):
        lens(eyes, 6, (s * 0.39, 2.76, 0.711), s * 0.96, 0.154, [1, 0.41, 0.018], skin)
    paired(
        detail,
        6,
        [
            (0.19, 2.58, 1.13, 0.073),
            (0.21, 2.45, 1.22, 0.046),
            (0.19, 2.29, 1.17, 0.005),
        ],
        hide,
        bone,
    )
    paired(
        detail,
        6,
        [
            (0.31, 2.79, 0.94, 0.078),
            (0.42, 2.87, 0.65, 0.114),
            (0.48, 2.94, 0.4, 0.074),
            (0.53, 3.11, 0.24, 0.004),
        ],
        skin,
        brass,
    )
    if elite:
        for i in range(8):
            t = i / 7
            y = 1.4 + t * 1.22
            w = 0.37 + 0.52 * sin(t * pi)
            z = 0.63 - 0.56 * t
            paired(
                detail,
                3 if i < 4 else 4,
                [
                    (0.13, y, z, 0.145),
                    (0.34, y + 0.03, z, 0.143),
                    (w, y + 0.12, z - 0.11, 0.133),
                    (w + 0.093, y + 0.245, z - 0.19, 0.012),
                ],
                skin,
                brass if i in (1, 5) else skin,
                8,
            )
    return bake(asset, name, parts, detail, eyes, "viper")


# Pigment slots start at atlas column two. Zero/one are pupil and sclera.
# Non-eye islands in column one (tusks, spikes and plumes) keep a bone finish.
palettes = {
    "blob_birb": ("plumage", [[0.026, 0.086, 0.185], [0.24, 0.399, 0.478], brass]),
    "fly_ghost": ("mist", [[0.049, 0.026, 0.137]]),
    "fly_ghost_skull": ("mist", [[0.042, 0.018, 0.106], bone]),
    "big_cactoro": ("bark", [[0.06, 0.178, 0.063], brass, carmine]),
    "blob_cactoro": ("bark", [[0.039, 0.142, 0.057], brass, carmine]),
    "big_dino": ("viper", [[0.269, 0.056, 0.022], hide, bone, carmine]),
    "big_tribal": ("bark", [hide, [0.105, 0.044, 0.018], brass]),
    "big_orc": (
        "hide",
        [[0.084, 0.163, 0.073], jade, hide, carmine, coal, brass, iron, hide, iron],
    ),
    "big_orc_skull": (
        "hide",
        [[0.052, 0.112, 0.091], jade, hide, iron, coal, brass, iron, hide, iron, bone],
    ),
    "fly_armabee": ("wasp", [coal, [0.293, 0.202, 0.137], brass]),
    "fly_armabee_evolved": (
        "wasp",
        [iron, brass, [0.251, 0.097, 0.045], carmine, bone],
    ),
    "blob_yeti": (
        "fur",
        [[0.36, 0.414, 0.428], [0.045, 0.145, 0.214], bone, carmine],
    ),
    "big_yeti": (
        "fur",
        [[0.401, 0.433, 0.451], [0.053, 0.124, 0.201], bone, carmine],
    ),
    "fly_glub": ("ice", [[0.051, 0.13, 0.194], [0.179, 0.305, 0.369]]),
    "fly_goleling": ("ice", [iron, [0.103, 0.225, 0.306]]),
    "fly_goleling_evolved": ("ice", [[0.079, 0.145, 0.214], iron, bone, frost, frost]),
    "blob_fish": (
        "viper",
        [[0.035, 0.113, 0.15], frost, carmine, [0.154, 0.285, 0.29]],
    ),
    "fly_hywirl": ("ice", [[0.042, 0.103, 0.232]]),
    "blob_alien": ("chitin", [[0.113, 0.029, 0.201], jade]),
    "big_alien": ("chitin", [[0.096, 0.035, 0.176], jade, carmine]),
    "fly_squidle": ("chitin", [[0.142, 0.032, 0.079], jade, carmine, bone]),
    "big_demon": ("hide", [carmine, coal]),
    "fly_alpaking_evolved": ("chitin", [[0.27, 0.073, 0.012], iron, hide]),
    "big_bluedemon": ("hide", [[0.054, 0.123, 0.185], iron, hide, iron]),
    "big_ninja": (
        "weave",
        [[0.025, 0.033, 0.054], coal, iron, brass, [0.266, 0.3, 0.325]],
    ),
    "blob_ninja": (
        "weave",
        [[0.025, 0.033, 0.054], coal, iron, brass, [0.266, 0.3, 0.325]],
    ),
    "blob_wizard": ("weave", [[0.099, 0.029, 0.18], brass]),
    "fly_dragon_evolved": (
        "viper",
        [[0.212, 0.045, 0.026], [0.165, 0.014, 0.04], bone],
    ),
}


def trim(name, part, detail, eyes, kind, colors):
    a, f = part
    codes = (a[UV][:, 0] * 32).astype(int)
    x, y, z = a[POS].T
    keep = np.ones(len(x), bool)
    iris = {
        "ice": [0.073, 0.75, 1.0],
        "mist": [0.19, 0.88, 0.69],
        "chitin": [0.32, 1.0, 0.54],
        "weave": [0.59, 0.27, 1.0],
    }.get(kind, [1.0, 0.316, 0.017])
    if name == "fly_alpaking_evolved":
        iris = [1.0, 0.14, 0.01]
    for k in islands(part):
        p = a[POS][k]
        cx, cy, cz = (p.max(0) + p.min(0)) * 0.5
        joint = np.bincount(a[J][k, 0]).argmax()
        # The original atlas maps each isolated eye to a black dash and a white ball.
        if (codes[k] == 0).any() and codes[k].max() == 1:
            keep[k] = False
            h = np.ptp(p, axis=0)[0] * 0.5
            s = np.sign(cx) if abs(cx) > 0.05 else 0
            yaw = s * (0.18 if "ninja" in name or name == "big_tribal" else 0.54)
            if name == "blob_fish":
                yaw = s * 0.91
            pos = (cx + h * 0.30 * sin(yaw), cy, cz + h * 0.68 * cos(yaw))
            round_pupil = name in (
                "blob_birb",
                "big_orc",
                "big_yeti",
                "blob_yeti",
                "big_ninja",
                "blob_ninja",
                "blob_wizard",
                "big_tribal",
            )
            lens(eyes, joint, pos, yaw, h * 0.94, iris, colors[0], round_pupil)
            # Brow grows from the bridge into a swept temporal ridge.
            if s:
                rings = [
                    (-1.08, 0.17, -0.54, 0.36),
                    (-0.63, 0.46, 0.05, 0.29),
                    (0.29, 0.62, 0.034, 0.345),
                    (1.19, 0.94, -0.42, 0.19),
                    (1.65, 1.32, -1.04, 0.012),
                ]
                detail.sweep(
                    joint,
                    [
                        (
                            pos[0] + h * (s * u * cos(yaw) + w * sin(yaw)),
                            cy + h * v,
                            pos[2] + h * (w * cos(yaw) - s * u * sin(yaw)),
                            h * r,
                        )
                        for u, v, w, r in rings
                    ],
                    colors[0],
                    tip=iron,
                )
            continue
        if "cactoro" in name and np.ptp(p, axis=0)[0] > 1.9 and cy > 2.4:
            keep[k] = False  # replace the sombrero with a thorn crown
        if name == "big_demon" and joint == 6 and cy > 2.88 and abs(cx) < 0.02:
            keep[k] = False  # halo
    if not keep.any():
        return None
    if name == "blob_birb":
        beak = codes == 4
        x[beak] *= 0.62 + 0.51 * y[beak]
        z[beak] += 0.13 * np.sin(3.5 * y[beak])
        y[beak] += 0.13
    if "yeti" in name or name in ("big_dino", "fly_squidle"):
        tongue = codes == (4 if name == "fly_squidle" else 5)
        if name == "blob_yeti":
            z[tongue] = 0.57 + 0.32 * (z[tongue] - 0.57)
            x[tongue] *= 0.65
        elif name == "big_dino":
            keep[tongue] = False
        else:
            z[tongue] -= 0.095
    if name == "big_alien":
        # Replace the pale belly button with an inset mineral core.
        codes[(codes == 1) & (y < 1.85)] = 3
    a[COL] = np.array([coal, bone] + colors)[codes]
    if name in ("big_orc", "big_orc_skull"):
        a[COL][codes == 4] = iron
    if name == "big_alien":
        vein = ramp(0.8, 0.98, np.cos(10 * y - 12 * abs(x))) * ramp(0.23, 0.8, abs(x))
        a[COL] += np.outer(vein, [0.004, 0.22, 0.145])
    if name in ("fly_armabee", "fly_armabee_evolved"):
        wing = abs(x) > 0.71
        a[COL][wing] *= np.array([0.84, 0.96, 1.16])
    if name in ("blob_wizard", "blob_ninja"):
        a[COL] += np.outer(ramp(0.67, 0, y) * (codes == 2), [0.079, 0.008, 0.058])
    # Broad light and shadow groups. Keep the feet cool, with a brighter crown.
    a[COL] *= (
        0.61
        + 0.5 * ramp(0.12, 1.95, y)
        + 0.044 * np.sin(4 * x + 3 * y + 2 * z) * np.sin(3 * y - 2 * z)
    )[:, None]
    if kind in ("viper", "wasp", "hide", "bark"):
        pattern = ramp(0.4, 0.87, np.cos(9 * y + abs(x) * 5 + 2 * np.sin(3 * z)))
        a[COL] *= 1 - 0.21 * pattern[:, None]
    if name in ("fly_ghost", "fly_ghost_skull"):
        # Mint wisps emerging from the trailing edge of the purple shroud.
        a[COL] += np.outer(ramp(1.42, 0.42, y) ** 2, [0.008, 0.172, 0.157])
    if name in ("fly_glub", "fly_hywirl", "fly_goleling", "fly_goleling_evolved"):
        a[COL] += np.outer(ramp(2.1, 3.12, y) ** 2, [0.044, 0.16, 0.219])
    if name == "blob_birb":
        bib = ramp(1.09, 0.36, y) * ramp(0.64, 1.34, z) * (codes == 2)
        a[COL] += np.outer(bib, [0.068, 0.184, 0.174])
    if name == "blob_birb":
        a[COL][codes == 4] *= 0.27 + 0.8 * y[codes == 4, None]
    tri = f.reshape(-1, 3)
    f = tri[keep[tri].all(1)].ravel()
    if not len(f):
        return None
    return project(prepare((a, f)), 1.1)


# Waist scale (width, depth, center), enamel, trim, inset gem.
liveries = {
    "big_orc": ((0.72, 0.572, -0.10), [0.047, 0.043, 0.077], brass, carmine),
    "big_orc_skull": (
        (0.72, 0.572, -0.10),
        [0.13, 0.019, 0.044],
        bone,
        [0.025, 0.49, 0.41],
    ),
    "big_tribal": (
        (0.67, 0.49, -0.104),
        [0.028, 0.126, 0.097],
        brass,
        [0.87, 0.206, 0.017],
    ),
    "big_demon": (
        (0.676, 0.48, -0.125),
        [0.052, 0.029, 0.082],
        brass,
        [0.95, 0.126, 0.003],
    ),
    "big_bluedemon": (
        (0.67, 0.502, -0.083),
        [0.049, 0.038, 0.104],
        frost,
        [0.025, 0.52, 0.86],
    ),
    "big_ninja": (
        (0.669, 0.47, -0.125),
        [0.091, 0.029, 0.148],
        brass,
        [0.54, 0.16, 0.95],
    ),
}


def fitted_sash(asset, name):
    # Drape a bevelled strap over the belly and sample the underlying skin weights.
    # Cast from the front of the chest, excluding the projecting jaw and weapons.
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree

    body, faces = asset.groups[0][0]
    tri = faces.reshape(-1, 3)
    tri = tri[
        np.isin(body[J][tri, 0], [1, 2, 3, 4, 5, 7, 21, 35, 36, 39, 40]).any(axis=1)
    ]
    tree = BVHTree.FromPolygons(body[POS].tolist(), tri.tolist(), all_triangles=True)
    _, cloth, edge, _ = liveries[name]
    t = Sculpt()
    weights = []
    if name == "big_ninja":
        cloth = [0.231, 0.019, 0.055]
    for u in np.linspace(0, 1, 16):
        for offset, pigment in [
            (-0.09, edge),
            (-0.072, edge),
            (-0.064, cloth),
            (0.064, cloth),
            (0.072, edge),
            (0.09, edge),
        ]:
            x = 0.31 - 0.72 * u
            if name == "big_ninja":
                x = -x
            if name == "big_bluedemon":
                x = 0.41 - 0.82 * u
                y = 1.259 + 0.88 * abs(x)
            else:
                y = 1.105 + 0.604 * u
            y += offset
            hit, _, idx, _ = tree.ray_cast(Vector((x, y, 0.485)), Vector((0, 0, -1)))
            assert hit is not None, (name, x, y)
            vs = tri[idx]
            p, q, r = body[POS][vs, :2].astype(float)
            b, c = np.linalg.solve(
                np.column_stack((q - p, r - p)), np.array([x, y]) - p
            )
            inf = np.zeros(len(asset.names))
            for v, w in zip(vs, (1 - b - c, b, c)):
                np.add.at(inf, body[J][v], body[W][v] * w)
            js = np.argsort(-inf)[:4]
            weights.append(np.maximum(inf[js], 0))
            t.joints.append(tuple(js))
            t.points.append((x, y, hit.z + 0.035))
            t.shades.append(np.asarray(pigment))
            i = len(t.points) - 1
            if i >= 6 and i % 6:
                # Wind both diagonal directions towards positive Z.
                if name == "big_ninja":
                    t.faces.extend((i - 7, i - 1, i, i - 7, i, i - 6))
                else:
                    t.faces.extend((i - 7, i, i - 1, i - 7, i - 6, i))
    a, idx = t.finish()
    a[W][:] = weights
    a[UV] = np.zeros((len(t.points), 2), "f")
    return a, idx


def fittings(name, tool):
    # Each belt has a dipped hem at the centre and two bright woven borders.
    # The buckle follows the same spine joint, with cuffs on the forearms.
    (rx, rz, cz), cloth, edge, gem = liveries[name]
    height = 1.038 if name.startswith("big_orc") else 1.075
    # Narrow wrap for the assassin, high segmented girdle on the pit fiend.
    span = {"big_ninja": 0.60, "big_demon": 1.33, "big_tribal": 0.81}.get(name, 1.0)
    tilt = {"big_ninja": 0.137, "big_tribal": -0.085}.get(name, 0.0)
    n = 16
    for i, (h, r, color) in enumerate(
        [
            (-0.124, 0.86, coal),
            (-0.105, 0.997, edge),
            (-0.076, 1.0, edge),
            (-0.062, 1.0, cloth),
            (0.074, 1.0, cloth),
            (0.093, 1.0, edge),
            (0.12, 0.998, edge),
            (0.122, 0.867, coal),
        ]
    ):
        for j in range(n):
            a = 2 * pi * j / n
            x = sin(a) * r * rx
            z = cos(a) * r * rz + cz
            y = height + h * span - 0.093 * max(0, cos(a)) ** 6 + tilt * x
            k = len(tool.points)
            tool.points.append((x, y, z))
            tool.joints.append((3, 0, 0, 0))
            tool.shades.append(np.array(color) * (0.76 + 0.24 * max(0, cos(a))))
            if i:
                q = k + 1 if j + 1 < n else k + 1 - n
                tool.faces.extend((k - n, q - n, k, q - n, q, k))
    y, z = height - 0.09, cz + rz
    tool.sweep(
        3,
        [(0, y, z - 0.071, 0.126), (0, y, z + 0.019, 0.164), (0, y, z + 0.066, 0.104)],
        iron,
        4,
        tip=edge,
    )
    tool.sweep(
        3, [(0, y, z + 0.059, 0.102), (0, y, z + 0.113, 0.01)], cloth, 4, tip=gem
    )
    if name in ("big_demon", "big_orc_skull"):
        # Overlapping hip guards and a tapered central tabard.
        for s in (-1, 1):
            tool.sweep(
                3,
                [
                    (0.46 * s, height + 0.092, 0.17, 0.09),
                    (0.528 * s, height - 0.038, 0.195, 0.148),
                    (0.566 * s, height - 0.207, 0.201, 0.119),
                    (0.587 * s, height - 0.382, 0.24, 0.003),
                ],
                iron,
                6,
                0.69,
                tip=edge,
            )
        tool.sweep(
            3,
            [
                (0, y - 0.032, z - 0.051, 0.13),
                (0, y - 0.2, z - 0.029, 0.145),
                (0, y - 0.485, z - 0.036, 0.004),
            ],
            cloth,
            6,
            0.31,
            tip=carmine,
        )
    if name == "big_orc_skull":
        return  # the massive spiked gauntlets are part of the original rig
    for sign, joint in [(1, 9), (-1, 23)]:
        if name == "big_tribal" and sign < 0:
            continue
        width = 0.26 if name == "big_ninja" else 0.217
        rows = [
            (1.23, 0.71, iron),
            (1.28, 0.99, edge),
            (1.32, 1, edge),
            (1.35, 1, cloth),
            (1.52, 1.077, cloth),
            (1.549, 1.1, edge),
            (1.587, 1.097, edge),
            (1.627, 0.81, iron),
        ]
        start = len(tool.shades)
        tool.sweep(
            joint, [(sign * x, 1.822, -0.153, r * width) for x, r, _ in rows], cloth, 9
        )
        if name in ("big_demon", "big_orc", "big_ninja"):
            for i in range(2 if name == "big_demon" else 1):
                u = 1.38 + i * 0.124
                tool.sweep(
                    joint,
                    [
                        (sign * u, 1.954, -0.14, 0.078),
                        (sign * (u - 0.04), 2.056, -0.13, 0.063),
                        (sign * (u - 0.16), 2.231, -0.18, 0.004),
                    ],
                    iron,
                    6,
                    tip=edge,
                )
        for i, (_, _, color) in enumerate(rows):
            for j in range(9):
                tool.shades[start + i * 9 + j] = np.array(color) * (
                    0.9 + 0.1 * cos(2 * pi * j / 9)
                )


def silhouette(name, t, eyes):
    # All positions here are rig bind coordinates, never world or encounter scale.
    if name == "blob_birb":
        for i in range(5):
            y = 0.81 + 0.17 * i
            paired(
                t,
                1,
                [
                    (0.68, y, 0.74, 0.135),
                    (0.98, y + 0.01, 0.57, 0.16),
                    (1.22, y + 0.08, 0.15, 0.116),
                    (1.38, y + 0.17, -0.29, 0.006),
                ],
                [0.023, 0.045, 0.08],
                [0.157, 0.272, 0.28],
                6,
                0.49,
            )
        paired(
            t,
            1,
            [
                (0.31, 1.03, 1.23, 0.104),
                (0.72, 1.34, 1.02, 0.115),
                (1.19, 1.58, 0.35, 0.007),
            ],
            iron,
            bone,
        )
        t.sweep(
            1,
            [
                (0, 0.86, 1.34, 0.22),
                (0, 0.75, 1.78, 0.27),
                (0, 0.61, 2.02, 0.165),
                (0, 0.37, 2.09, 0.08),
                (0, 0.16, 1.97, 0.004),
            ],
            brass,
            9,
            0.72,
            coal,
        )
    elif "cactoro" in name:
        small = name.startswith("blob")
        joint, y, r = (1, 1.6, 0.81) if small else (6, 2.69, 0.56)
        if small:
            y += 0.34
        for level in range(2):
            for i in range(11):
                phi = 2 * pi * (i + 0.5 * level) / 11
                dx, dz = r * cos(phi), r * sin(phi)
                h = y + level * 0.21
                k = 1 - 0.32 * level
                t.sweep(
                    joint,
                    [
                        (dx * 0.34, h - 0.24, dz * 0.34, 0.134),
                        (dx * 0.79 * k, h, dz * 0.79 * k, 0.123),
                        (dx * 1.15 * k, h + 0.19, dz * 1.15 * k, 0.063),
                        (
                            dx * 1.58 * k,
                            h + 0.34 + 0.36 * level + 0.086 * sin(7 * phi),
                            dz * 1.58 * k,
                            0.005,
                        ),
                    ],
                    [0.061, 0.088, 0.024],
                    6,
                    tip=bone,
                )
    elif name in (
        "big_orc",
        "big_orc_skull",
        "big_tribal",
        "big_dino",
        "big_yeti",
        "big_demon",
        "big_bluedemon",
        "big_ninja",
        "big_alien",
    ):
        # Layered scapular plates, forged, furred or mineral according to species.
        color = {
            "big_yeti": frost,
            "big_dino": hide,
            "big_alien": jade,
            "big_tribal": hide,
        }.get(name, iron)
        tip = (
            bone
            if name in ("big_orc_skull", "big_dino")
            else color if name == "big_yeti" else brass
        )
        if name in ("big_orc", "big_orc_skull", "big_demon"):
            for i in range(3):
                x = 0.47 + 0.115 * i
                rings = [
                    (x - 0.21, 1.52, 0.01, 0.145),
                    (x, 1.77 - 0.058 * i, 0.01, 0.258),
                    (x + 0.137, 1.925 - 0.09 * i, -0.032, 0.165),
                    (x + 0.34, 2.102 - 0.115 * i, -0.162, 0.008),
                ]
                if name == "big_orc":
                    t.sweep(4, rings, color, 8, tip=tip)
                else:
                    paired(
                        t, 4, rings, color, carmine if name == "big_demon" else tip, 8
                    )
        if name in ("big_alien", "big_bluedemon"):
            for i in range(3):
                paired(
                    t,
                    4,
                    [
                        (0.34, 1.58, 0.1 - 0.15 * i, 0.132),
                        (0.57, 1.8, 0.04 - 0.15 * i, 0.137),
                        (0.76, 2.12, -0.17 - 0.15 * i, 0.056),
                        (0.68, 2.38 - 0.083 * i, -0.25 - 0.15 * i, 0.004),
                    ],
                    iron,
                    jade if name == "big_alien" else frost,
                )
        if name == "big_ninja":
            for i in range(2):
                paired(
                    t,
                    5,
                    [
                        (0.09, 1.76, 0.19, 0.136),
                        (0.401, 1.832, 0.072 - 0.16 * i, 0.123),
                        (0.59, 2.028, -0.108 - 0.18 * i, 0.073),
                        (0.619, 2.196, -0.318 - 0.18 * i, 0.005),
                    ],
                    iron,
                    brass if i else coal,
                )
        if name == "big_yeti":
            for i in range(4):
                paired(
                    t,
                    4,
                    [
                        (0.31, 1.763, 0.29 - 0.17 * i, 0.146),
                        (0.546, 1.715, 0.29 - 0.17 * i, 0.19),
                        (0.807, 1.459 - 0.04 * i, 0.24 - 0.17 * i, 0.006),
                    ],
                    frost,
                    [0.39, 0.43, 0.43],
                )
        if name in ("big_orc", "big_orc_skull", "big_bluedemon"):
            paired(
                t,
                6,
                [
                    (0.29, 1.87, 0.384, 0.103),
                    (0.35, 1.96, 0.585, 0.087),
                    (0.39, 2.061, 0.632, 0.048),
                    (0.41, 2.155, 0.67, 0.005),
                ],
                hide,
                bone,
            )
        if name == "big_dino":
            for i in range(5):
                z = 0.26 - 0.203 * i
                t.sweep(
                    6,
                    [
                        (0, 2.66, z, 0.165),
                        (0, 2.962, z - 0.1, 0.114),
                        (0, 3.36 - i * 0.07, z - 0.29, 0.009),
                    ],
                    hide,
                    7,
                    tip=brass,
                )
        if name == "big_tribal":
            paired(
                t,
                6,
                [
                    (0.41, 2.17, 0.29, 0.115),
                    (0.53, 2.25, 0.44, 0.08),
                    (0.68, 2.59, 0.43, 0.003),
                ],
                hide,
                bone,
            )
    elif "armabee" in name:
        queen = name.endswith("evolved")
        for i in range(3 if queen else 1):
            x = 0.18 * i
            t.sweep(
                4,
                [
                    (x, 2.44, 0.11, 0.16),
                    (x, 2.69, 0.07, 0.115),
                    (x, 3.21 - i * 0.12, -0.27, 0.008),
                ],
                iron,
                tip=brass,
            )
            if i:
                t.sweep(
                    4,
                    [
                        (-x, 2.44, 0.11, 0.16),
                        (-x, 2.69, 0.07, 0.115),
                        (-x, 3.21 - i * 0.12, -0.27, 0.008),
                    ],
                    iron,
                    tip=brass,
                )
        paired(
            t,
            4,
            [
                (0.31, 2.0, 0.25, 0.123),
                (0.37, 1.84, 0.56, 0.115),
                (0.25, 1.63, 0.68, 0.073),
                (0.063, 1.59, 0.71, 0.004),
            ],
            coal,
            brass,
        )
    elif name in ("fly_ghost", "fly_ghost_skull"):
        for i in range(3):
            paired(
                t,
                7,
                [
                    (0.34, 2.33, 0.1 - 0.17 * i, 0.143),
                    (0.56, 2.56, 0.08 - 0.17 * i, 0.105),
                    (0.64 + 0.12 * i, 2.95 - 0.12 * i, -0.11 - 0.22 * i, 0.065),
                    (0.57 + 0.15 * i, 3.35 - 0.16 * i, -0.29 - 0.22 * i, 0.004),
                ],
                coal,
                [0.095, 0.277, 0.229],
            )
    elif name in (
        "fly_glub",
        "fly_goleling",
        "fly_goleling_evolved",
        "fly_hywirl",
        "blob_fish",
    ):
        j, y, u = {
            "fly_glub": (4, 2.62, 0.44),
            "fly_hywirl": (7, 2.33, 0.58),
            "blob_fish": (1, 1.25, 0.68),
            "fly_goleling": (4, 2.4, 0.52),
            "fly_goleling_evolved": (4, 2.79, 0.63),
        }[name]
        for i in range(4):
            z = 0.16 - 0.19 * i
            paired(
                t,
                j,
                [
                    (u * 0.47, y - 0.28, z, 0.146),
                    (u * 0.82, y - 0.06 * i, z, 0.119),
                    (u + 0.11, y + 0.127 - 0.069 * i, z - 0.08, 0.086),
                    (u + 0.27 + 0.086 * i, y + 0.45 - 0.108 * i, z - 0.28, 0.003),
                ],
                iron,
                frost,
                5,
            )
    elif name in ("fly_squidle", "blob_alien"):
        j, y, z = (4, 1.88, 0.34) if name == "fly_squidle" else (1, 0.95, 0.42)
        for i in range(3):
            x = 0.159 + 0.123 * i
            paired(
                t,
                j,
                [
                    (x, y, z - 0.05, 0.103),
                    (x, y - 0.239, z + 0.22, 0.084),
                    (x + 0.106, y - 0.47, z + 0.21, 0.047),
                    (x + 0.164, y - 0.78 + 0.066 * i, z - 0.056, 0.025),
                    (x + 0.079, y - 0.92 + 0.068 * i, z - 0.188, 0.004),
                ],
                [0.143, 0.039, 0.096],
                jade,
            )
    elif name in ("fly_alpaking_evolved", "fly_dragon_evolved"):
        j, y = (4, 2.48) if "alpa" in name else (7, 2.73)
        for i in range(3):
            paired(
                t,
                j,
                [
                    (0.21, y - 0.12, 0.094 - 0.19 * i, 0.151),
                    (0.39, y + 0.106 - 0.06 * i, 0.02 - 0.19 * i, 0.116),
                    (0.53, y + 0.363 - 0.102 * i, -0.175 - 0.24 * i, 0.061),
                    (0.47, y + 0.669 - 0.14 * i, -0.31 - 0.25 * i, 0.003),
                ],
                coal,
                [0.54, 0.109, 0.008],
            )
    elif name in ("blob_ninja", "blob_wizard"):
        for i in range(3):
            paired(
                t,
                1,
                [
                    (0.34, 0.58, 0.42 - 0.22 * i, 0.16),
                    (0.7, 0.4, 0.38 - 0.22 * i, 0.17),
                    (1.05, 0.19, 0.29 - 0.22 * i, 0.098),
                    (1.22, 0.01, 0.22 - 0.22 * i, 0.006),
                ],
                iron,
                brass,
                6,
            )
    if name in ("big_yeti", "blob_yeti"):
        j, x, y = (6, 0.46, 2.28) if name == "big_yeti" else (1, 1.021, 1.6)
        if name == "blob_yeti":
            paired(
                t,
                1,
                [
                    (0.566, 1.084, 0.742, 0.111),
                    (0.597, 0.942, 0.972, 0.093),
                    (0.603, 0.741, 1.078, 0.05),
                    (0.554, 0.596, 1.104, 0.004),
                ],
                hide,
                bone,
            )
        else:
            paired(
                t,
                6,
                [
                    (0.268, 1.986, 0.475, 0.078),
                    (0.304, 1.901, 0.613, 0.062),
                    (0.294, 1.726, 0.652, 0.006),
                ],
                hide,
                bone,
            )
        for i in range(6):
            paired(
                t,
                j,
                [
                    (x - 0.084, y, 0.17 - 0.136 * i, 0.17),
                    (x + 0.124, y - 0.185, 0.23 - 0.136 * i, 0.182),
                    (x + 0.24, y - 0.59 - 0.09 * cos(i), 0.23 - 0.136 * i, 0.008),
                ],
                iron,
                [0.39, 0.483, 0.5],
            )
    if name in ("fly_ghost_skull", "big_orc_skull"):
        j, x, y, z = (
            (7, 0.261, 2.006, 0.596)
            if name == "fly_ghost_skull"
            else (6, 0.232, 2.335, 0.673)
        )
        for s in (-1, 1):
            lens(eyes, j, (x * s, y, z), s * 0.38, 0.176, [0.17, 0.92, 0.77], coal)


def crypt(asset, name):
    parts = []
    t, eyes = Sculpt(), Sculpt()
    if name == "more_bat":
        # Keep the eyes' independent, animated rigid node.
        for (a, f), color in zip(asset.groups[0], [iron, coal, hide, carmine]):
            a[COL] = np.tile(color, (len(a[POS]), 1))
            parts.append(project(prepare((a, f)), 0.92))
        paired(
            t,
            5,
            [
                (0.134, 2.96, 1.114, 0.062),
                (0.172, 2.788, 1.243, 0.04),
                (0.156, 2.62, 1.239, 0.004),
            ],
            hide,
            bone,
        )
        parts.append(project(t.finish(), 1.0))
        for (a, f), color in zip(asset.groups[1], [coal, [0.35, 0.054, 0.005]]):
            a[COL] = np.tile(color, (len(a[POS]), 1))
            a[UV][:] = 0
        material(asset, "plumage", packed=True)
        asset.doc["materials"][0]["name"] = "Crypt bat | fur"
        return pack(asset, [[(0, parts)], [(0, asset.groups[1])]])
    if name == "more_skeleton":
        a, f = asset.groups[0][0]
        x, y, z = a[POS].T
        a[COL] = (
            np.tile(bone, (len(x), 1))
            * (0.66 + 0.22 * np.cos(9 * y + x * 5 + z * 3))[:, None]
        )
        parts.append(project(prepare((a, f)), 0.87))
        for s in (-1, 1):
            lens(
                eyes,
                15,
                (0.277 * s, 4.263, 0.577),
                s * 0.39,
                0.188,
                [0.11, 0.76, 0.67],
                coal,
            )
        for i in range(3):
            paired(
                t,
                13,
                [
                    (0.43, 3.21, 0.014, 0.126),
                    (0.682, 3.44 - 0.09 * i, 0.025, 0.249),
                    (0.822 + 0.126 * i, 3.6 - 0.12 * i, 0.037, 0.128),
                    (1.115 + 0.11 * i, 3.757 - 0.134 * i, -0.12, 0.008),
                ],
                iron,
                brass,
            )
        paired(
            t,
            15,
            [
                (0.404, 4.581, 0, 0.17),
                (0.589, 4.853, -0.09, 0.142),
                (0.663, 5.23, -0.263, 0.089),
                (0.567, 5.403, -0.433, 0.004),
            ],
            iron,
            brass,
        )
        return bake(asset, name, parts, t, eyes, "bark")
    for i, (a, f) in enumerate(asset.groups[0]):
        x, y, z = a[POS].T
        a[COL] = np.tile(jade if not i else coal, (len(x), 1))
        if not i:
            a[COL] += np.outer(
                ramp(0.34, 0.97, np.sin(y * 9 + np.cos(x * 7) + np.sin(z * 5))),
                [0.148, 0.237, 0.014],
            )
        else:
            a[COL] += np.outer(ramp(0.89, 1.02, abs(z)), [0.28, 0.53, 0.022])
        parts.append(project(prepare((a, f)), 1.19))
    for i in range(5):
        for sign in (-1, 1):
            z = sign * (0.44 - 0.162 * i)
            t.sweep(
                1,
                [
                    (0.26, 1.51, z, 0.14),
                    (0.36, 1.84, z, 0.11),
                    (0.5 + 0.075 * i, 2.18 - 0.102 * i, z, 0.007),
                ],
                jade,
                tip=[0.33, 0.41, 0.077],
            )
    return bake(asset, name, parts, t, eyes, "frog")


def puglin(asset, chief):
    # Retain authored normal, metal/roughness and emission maps.
    parts = []
    for i, mesh in enumerate(asset.groups[:3]):
        a, f = mesh[0]
        x, y, z = a[POS].T
        if i == 0:
            stripes = (
                ramp(0.3, 0.96, np.sin(63 * x + 24 * y))
                * ramp(0.679, 0.83, y)
                * ramp(0.2, 0.357, z)
            )
            a[COL] *= [0.53, 0.42, 0.67] if chief else [0.464, 0.516, 0.714]
            a[COL] *= 1 - np.outer(stripes, [0.21, 0.74, 0.74])
        if i == 2:
            # Lengthen each tusk about its gum line.
            y[:] = 0.672 + (y - 0.672) * (1.73 if chief else 1.33)
        a[COL] *= surface((a, f), 0.079, 0.42, 0.046)
        parts.append((a, f))
    # Copper armlets on the shared Puglin rig. Use an non-emissive patch
    # of the existing leather atlas to keep the same number of primitives.
    guards = Sculpt()
    for side in (-1, 1):
        joint = asset.names.index("lowerarm_l" if side == 1 else "lowerarm_r")
        guards.sweep(
            joint,
            [
                (side * 0.371, 0.654, 0.004, 0.048),
                (side * 0.394, 0.654, 0.004, 0.07),
                (side * 0.455, 0.654, 0.004, 0.073),
                (side * 0.478, 0.654, 0.004, 0.05),
            ],
            [0.065, 0.131, 0.42],
            9,
            tip=[0.174, 0.261, 0.54],
        )
        for x in (0.393, 0.455):
            guards.sweep(
                joint,
                [
                    (side * (x - 0.006), 0.654, 0.004, 0.065),
                    (side * x, 0.654, 0.004, 0.076),
                    (side * (x + 0.009), 0.654, 0.004, 0.067),
                ],
                brass,
                9,
                tip=[1.0, 0.84, 0.25],
            )
        if chief:
            guards.sweep(
                joint,
                [
                    (side * 0.424, 0.701, 0.004, 0.032),
                    (side * 0.418, 0.735, 0.004, 0.023),
                    (side * 0.382, 0.799, 0.002, 0.001),
                ],
                iron,
                7,
                tip=bone,
            )
    part = guards.finish()
    part[0][UV] = np.tile(np.array([47.5, 422.5], "f") / 512, (len(guards.points), 1))
    parts.append(part)
    batches = [(0, parts)]
    if chief:
        t = Sculpt()
        head = asset.names.index("Head")
        # Open iron circlet with beaten brass edges and alternating pointed tines.
        for i in range(14):
            theta = 2 * pi * i / 14
            dx, dz = sin(theta), cos(theta)
            t.sweep(
                head,
                [
                    (dx * 0.154, 0.85, 0.214 + dz * 0.154, 0.039),
                    (dx * 0.167, 0.915, 0.214 + dz * 0.167, 0.044),
                    (dx * 0.178, 0.957, 0.214 + dz * 0.178, 0.027),
                    (dx * 0.193, 1.071 - 0.068 * (i % 2), 0.214 + dz * 0.193, 0.002),
                ],
                iron,
                7,
                tip=brass,
            )
        asset.doc["materials"][1] = painted("Gronk | crown", 0.44, 0.64)
        batches.append((1, [t.finish()]))
    return combine(asset, 0, batches)


def astral(asset):
    # Preserve the independent emissive eye shader and original body UV seams.
    body, eyes = [], []
    old = asset.doc["materials"]
    for mesh, primitives in zip(asset.doc["meshes"], asset.groups):
        for prim, (a, f) in zip(mesh["primitives"], primitives):
            mat = old[prim["material"]]
            if mat["name"] == "M_Alien_Eyes":
                eyes.append((a, f))
                eye_material = mat
                continue
            pigment = {
                "M_Alien_Body_Blue": [0.073, 0.162, 0.261],
                "M_Alien_Orange": [0.18, 0.036, 0.014],
                "M_Alien_Cyan": [0.022, 0.155, 0.143],
            }[mat["name"]]
            x, y, z = a[POS].T
            bands = ramp(0.64, 0.95, np.cos(14 * y + abs(x) * 12 + 2 * np.sin(5 * z)))
            a[COL] = np.tile(pigment, (len(x), 1)) * (0.82 + 0.246 * bands[:, None])
            a[UV] *= 4
            body.append(prepare((a, f)))
    material(asset, "chitin", packed=True)
    asset.doc["materials"][0]["name"] = "Astral | carapace"
    asset.doc["materials"].append(eye_material)
    pack(asset, [[(0, body)]])
    return combine(asset, 0, [(0, body), (1, eyes)])


def build(asset, name):
    if name.startswith("basic_"):
        return forest(asset, name)
    if name.startswith("more_"):
        return crypt(asset, name)
    detail, eyes = Sculpt(), Sculpt()
    kind, colors = palettes[name]
    parts = []
    for mesh in asset.groups:
        for part in mesh:
            painted = trim(name, part, detail, eyes, kind, colors)
            if painted:
                parts.append(painted)
    if name in liveries:
        fittings(name, detail)
        if name != "big_tribal":
            parts.append(fitted_sash(asset, name))
    silhouette(name, detail, eyes)
    return bake(asset, name, parts, detail, eyes, kind)


if __name__ == "__main__":
    src, dest = map(Path, sys.argv[sys.argv.index("--") + 1 :])
    assert src.resolve() != dest.resolve()
    for name in [
        *palettes,
        "basic_snake",
        "basic_snake_angry",
        "basic_spider",
        "more_bat",
        "more_slime",
        "more_skeleton",
    ]:
        rel = Path("monsters/qm") / (name + ".glb")
        asset = Asset(src / rel)
        asset.save(dest / rel, build(asset, name))

    for name in (
        "monster_puglin",
        "monster_puglin_chieftain",
        "monster_alien_scolitex",
        "monster_alien_oculichrysalis",
        "monster_alien_cyclop",
    ):
        rel = Path("monsters") / (name + ".glb")
        asset = Asset(src / rel)
        batches = (
            astral(asset)
            if "alien" in name
            else puglin(asset, name.endswith("chieftain"))
        )
        asset.save(dest / rel, batches)
