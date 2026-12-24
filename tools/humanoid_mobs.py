"""Sculpts, paints and skins human-shaped foes on the game's own mannequin skeleton (no paid assets, no downloads).

    blender -b -P tools/humanoid_mobs.py -- bones|raider|orc|warchief|wraith|wraithlord|cactus|yeti|yetiling|golem|goleling|frostmaw|cyclops|stalker|fiend|azhazel|imp|cryoimp|assassin|magus|shade <out_dir> [preview]

The skeleton and its nine clips come from monster_imp.glb; shoulders, arms and stance are re-proportioned per foe.
The body is primitives fused by a voxel remesh, displaced and coloured per vertex, baked onto a light copy.
Helpers are shared with meadow_mobs.py. Front is -Y, up is +Z, a T-pose with the arms along X.
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, 'meadow_mobs.py'), encoding='utf-8').read().split('# ------------------------------------------------------------------ the creatures')[0].split('"""', 2)[2])
def tag(o, bone): o['bone'] = bone; return o
bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, '..', 'public/assets/models/monsters/monster_imp.glb'))
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for o in list(bpy.data.objects):
    if o is not rig: bpy.data.objects.remove(o)
rig.matrix_world = Matrix(); J = {}
SPEC = {'yeti': dict(wide=.1, arm=1.3, stance=.06, tris=16500, sz=1024), 'yetiling': dict(wide=.06, arm=1.16, stance=.05, tris=9500, sz=1024), 'golem': dict(wide=.15, arm=1.34, stance=.075, tris=12500, sz=1024), 'goleling': dict(wide=.09, arm=1.16, stance=.06, tris=9000, sz=1024), 'frostmaw': dict(wide=.2, arm=1.42, stance=.1, tris=20000, sz=2048), 'cyclops': dict(wide=.14, arm=1.3, stance=.08, tris=19000, sz=2048), 'stalker': dict(wide=.03, arm=1.3, stance=.03, tris=11000, sz=1024), 'fiend': dict(wide=.1, arm=1.28, stance=.06, tris=15000, sz=1024), 'azhazel': dict(wide=.15, arm=1.32, stance=.085, tris=26000, sz=2048), 'imp': dict(wide=.03, arm=1.22, stance=.03, tris=10500, sz=1024), 'cryoimp': dict(wide=.03, arm=1.22, stance=.03, tris=10500, sz=1024), 'assassin': dict(wide=.015, arm=1.06, stance=.01, tris=12500, sz=1024), 'magus': dict(wide=.02, arm=1.08, stance=.0, tris=12500, sz=1024), 'shade': dict(wide=.0, arm=1.04, stance=.0, tris=10000, sz=1024), 'bones': dict(wide=.0, arm=1.06, stance=.0, tris=10500, sz=1024), 'raider': dict(wide=.015, arm=1.05, stance=.01, tris=9500, sz=1024), 'orc': dict(wide=.085, arm=1.2, stance=.05, tris=10500, sz=1024), 'wraith': dict(wide=.01, arm=1.12, stance=.0, tris=9000, sz=1024), 'wraithlord': dict(wide=.03, arm=1.2, stance=.0, tris=11000, sz=1024), 'cactus': dict(wide=.05, arm=1.04, stance=.075, tris=9500, sz=1024), 'warchief': dict(wide=.115, arm=1.26, stance=.065, tris=19000, sz=2048)}[WHAT]

def reshape():
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT'); eb = rig.data.edit_bones
    for b in eb: b.use_connect = False
    for s, k in ((1, 'l'), (-1, 'r')):
        el = eb['upperarm_' + k].head.x
        for b in eb:
            if not b.name.endswith('_' + k): continue
            leg = any(q in b.name for q in ('thigh', 'calf', 'foot', 'ball'))
            if leg: b.head.x += s * SPEC['stance']; b.tail.x += s * SPEC['stance']; continue
            for e in ('head', 'tail'):
                v = getattr(b, e); x = v.x * s; x0 = el * s
                if x > x0 - 1e-4: h = eb['hand_' + k].head.x * s; x = x0 + SPEC['wide'] + (min(x, h) - x0) * SPEC['arm'] + max(0, x - h) * (1 + (SPEC['arm'] - 1) * 1.6) if b.name != 'clavicle_' + k or e == 'tail' else x
                v.x = s * x; setattr(b, e, v)
    for b in eb: J[b.name] = np.array(b.head); J[b.name + '>'] = np.array(b.tail)
    bpy.ops.object.mode_set(mode='OBJECT')
reshape()
A = np.array
def j(n, s=1, k=0): p = J[n if n in J else n + ('_l' if s > 0 else '_r')]; return p + A([0, 0, 0]) + k
def lerp(a, b, t): return a + (b - a) * t
def off(p, x=0, y=0, z=0): return A(p) + A([x, y, z])
FING = ('index', 'middle', 'ring')
def hand(s, r, fr, fuse_to):                     # palm and three fingers and a thumb along their bones
    h, m = j('hand', s), j('middle_01', s); fuse_to.append(ball(lerp(h, m, .5), (np.linalg.norm(m - h) * .62, r * 1.05, r * .52)))
    for i, f in enumerate(FING):
        a, b, c = j(f + '_01', s), j(f + '_02', s), j(f + '_03', s); e = c + (c - b) * 1.05; root = off(h, 0, (i - 1) * r * .5, 0); fuse_to.append(limb([lerp(root, a, .55), a, b, c, e], [fr * 1.1, fr * 1.12, fr, fr * .92, fr * .62], 10, 3))
    a, b, c = j('thumb_01', s), j('thumb_02', s), j('thumb_03', s); fuse_to.append(limb([lerp(h, a, .3), a, b, c, c + (c - b)], [fr * 1.3, fr * 1.25, fr * 1.1, fr, fr * .6], 10, 3))
def ringband(c, ax, r, w, t, seg=26, wob=0):         # a strap or cuff: a flat band round axis ax
    ax = Vector(ax).normalized(); q = Vector((0, 0, 1)).rotation_difference(ax).to_matrix(); r = (r, r) if np.isscalar(r) else r; V, F = [], []; prof = [(-w / 2, 0), (-w / 2, t), (w / 2, t), (w / 2, 0)]
    for i in range(seg):
        a = i / seg * 6.2832; k = 1 + wob * math.sin(a * 5 + 1)
        for z, d in prof: V.append(A(c) + A(q @ Vector(((r[0] + d) * k * math.cos(a), (r[1] + d) * k * math.sin(a), z))))
    for i in range(seg):
        for p in range(4): a, b = i * 4 + p, i * 4 + (p + 1) % 4; n = ((i + 1) % seg) * 4; F.append((a, n + p, n + (p + 1) % 4, b))
    o = mesh_obj('band', V, F); o['keep'] = 1; return o
def spike(p, d, h, r, bone, c1='b8a886', c2='f0e6cc'):
    d = A(d, float); d /= np.linalg.norm(d); o = limb([A(p), A(p) + d * h * .5, A(p) + d * h], [r, r * .62, r * .06], 10, 3); w = verts(o); paint(o, mix(col(c1), col(c2), ss(0, 1, ((w - A(p)) @ d) / h)) * (.8 + .35 * fbm(w * 40, 2))[:, None]); return tag(o, bone)
def leather(o, bone, c='4a3020', rough=.03):
    w = verts(o); f = fbm(w * 28 + 3); g = fbm(w * 7); paint(o, mix(col(c) * .62, col(c) * 1.35, f * .6 + g * .4)); return tag(o, bone)
def iron(o, bone, c='5b5d60', rust=.5):
    w = verts(o); f = fbm(w * 22 + 9); g = fbm(w * 6 + 2); k = mix(col(c) * .6, col(c) * 1.5, ss(.3, .75, f)); k = mix(k, col('6e3c1f'), ss(.62 - .3 * rust, .8 - .2 * rust, g) * .8); paint(o, k); return tag(o, bone)
def rags(cx, cy, z0, z1, r0, r1, a0, a1, seg, rows, seed, c1, c2, fold=.12, bone=None):      # a hanging cloth, torn along its lower edge
    V, F = [], []; r = np.random.default_rng(seed); tear = np.interp(np.linspace(0, 1, seg + 1), np.linspace(0, 1, 9), r.random(9)) * .55 + r.random(seg + 1) * .22
    for i in range(rows + 1):
        for k in range(seg + 1):
            u = i / rows; a = a0 + (a1 - a0) * k / seg; f = 1 + fold * u * math.sin(k * 1.35 + seed + 1.1 * math.sin(k * .4)); R0 = (r0[0] + (r1[0] - r0[0]) * u) * f, (r0[1] + (r1[1] - r0[1]) * u) * f; L = 1 - tear[k] * .5
            V.append((cx + R0[0] * math.sin(a), cy - R0[1] * math.cos(a), z0 + (z1 - z0) * u * L))
    n = seg + 1
    for i in range(rows):
        for k in range(seg): F.append((i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k))
    o = mesh_obj('rags', V, F); mod(o, 'SOLIDIFY', thickness=.008, offset=0); w = verts(o); f = fbm(w * A([26, 26, 9])); h = ss(z0, z1, w[:, 2]); weave = .5 + .5 * np.sin(w[:, 2] * 420) * np.sin((w[:, 0] + w[:, 1]) * 420); paint(o, mix(col(c1), col(c2), f * .7 + h * .3) * (.86 + .14 * weave)[:, None]); o['cloth'] = 1
    if bone: o['bone'] = bone
    return o

# weights: every named bone has a reach; vertices share the nearest few
def reach(k): return SPEC.get('reach', 1) * (.13 if k in ('pelvis',) or 'spine' in k else .1 if k in ('Head', 'neck_01') else .07 if 'clavicle' in k else .085 if any(q in k for q in ('thigh', 'calf', 'upperarm', 'lowerarm')) else .05 if any(q in k for q in ('foot', 'ball', 'hand')) else .026)
SK = [k for k in J if not k.endswith('>') and k != 'root' and 'leaf' not in k and 'pinky' not in k]
def weights(p, sharp=1):
    W = {}
    for k in SK:
        a, b = J[k], J[k + '>']
        if k == 'Head': b = off(a, 0, -.04, .22)
        d = segdist(p, a, b); W[k] = np.exp(-(d / reach(k)) ** 2 * 1.6 * sharp) + 1e-7 / (d + .01) ** 2 * 1e-3
        if k.endswith('_l') or k.endswith('_r'): W[k] = W[k] * ss(-.03, .03, p[:, 0] * (1 if k.endswith('_l') else -1))
    return W
def segdist(p, a, b): a, b = A(a, float), A(b, float); t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a) + 1e-12), 0, 1); return np.linalg.norm(p - (a + t[:, None] * (b - a)), axis=1)

# ------------------------------------------------------------------ an orc's body
def orc_body(big):
    g = 1.0 + .1 * big; sh = []; hd = off(j('Head'), 0, -.015, .06)
    sh += [ball((0, .04, .86), (.215 * g, .175 * g, .13)), ball((0, .0, .985), (.225 * g, .195 * g, .16)), ball((0, -.045, .95), (.17 * g, .165 * g, .12)), ball((0, .02, 1.13), (.27 * g, .19 * g, .17)), ball((0, .045, 1.22), (.31 * g, .165 * g, .14))]
    for s in (1, -1):
        u, l, h = j('upperarm', s), j('lowerarm', s), j('hand', s)
        sh += [ball((s * .135 * g, -.125 * g, 1.215), (.155 * g, .095, .105), (0, s * -.25, 0)), ball((s * .19 * g, .1, 1.17), (.12, .1, .17)), ball((s * .11, .0, 1.36), (.15, .085, .075), (0, s * .5, 0)), ball(off(u, s * -.01, 0, .02), (.135 * g, .135 * g, .125 * g))]
        sh.append(limb([off(u, s * -.04), lerp(u, l, .35), lerp(u, l, .7), l], [.105 * g, .112 * g, .098 * g, .078 * g], 18, 6)); sh.append(ball(off(lerp(u, l, .5), 0, -.03, .02), (.1, .062 * g, .06 * g))); sh.append(ball(off(lerp(u, l, .52), 0, .045, -.015), (.11, .058 * g, .06 * g)))
        sh.append(limb([l, lerp(l, h, .28), lerp(l, h, .7), h], [.078 * g, .1 * g, .078 * g, .058 * g], 18, 6)); hand(s, .068 * g, .027 * g, sh)
        t, k, f = j('thigh', s), j('calf', s), j('foot', s); sh.append(limb([off(t, s * .01, 0, .03), lerp(t, k, .35), lerp(t, k, .75), off(k, 0, -.01)], [.135 * g, .132 * g, .1 * g, .083 * g], 18, 6)); sh.append(ball(off(lerp(t, k, .4), s * .01, -.055), (.082, .06, .16))); sh.append(ball(off(t, -s * .0, .075, .02), (.11, .1, .12)))
        sh.append(limb([k, lerp(k, f, .3), lerp(k, f, .75), off(f, 0, .0, .02)], [.083 * g, .092 * g, .062 * g, .06 * g], 16, 6)); sh.append(ball(off(lerp(k, f, .3), 0, .045), (.065, .06, .12))); sh.append(ball(off(f, 0, -.07, -.035), (.075 * g, .135, .048))); sh.append(ball(off(f, 0, .015, -.03), (.058, .062, .05)))
        for q in range(3): sh.append(ball(off(f, s * (q - 1) * .046, -.185 + .012 * abs(q - .6), -.05), (.028, .045, .026)))
    sh += [limb([(0, .03, 1.3), (0, -.03, 1.37), off(hd, 0, .01, -.03)], [.15, .118, .1], 18, 5), ball(off(hd, 0, .0, .055), (.102, .125, .112)), ball(off(hd, 0, -.075, -.02), (.092, .092, .075)), ball(off(hd, 0, -.105, -.055), (.088, .072, .05)), ball(off(hd, 0, -.112, .062), (.092, .036, .026)), ball(off(hd, 0, -.152, .012), (.034, .03, .028)), ball(off(hd, 0, -.135, .038), (.018, .03, .03))]
    for s in (1, -1): sh += [ball(off(hd, s * .066, -.085, .0), (.035, .035, .03)), limb([off(hd, s * .092, .005, .04), off(hd, s * .15, .03, .068), off(hd, s * .212, .06, .078)], [.032, .026, .005], 10, 4), ball(off(hd, s * .023, -.158, .002), (.018, .02, .016))]
    b = fuse(sh, .0068 if big else .0075, 4); v, n = verts(b), norms(b); p = v.copy(); q = p - hd
    # sculpt: abdominals, wrinkles, veins, pores
    ab = np.exp(-(p[:, 0] / .13) ** 4) * ss(.86, .93, p[:, 2]) * ss(1.14, 1.08, p[:, 2]) * (n[:, 1] < -.2); gr = np.exp(-(p[:, 0] / .009) ** 2) + sum(np.exp(-((p[:, 2] - z - .02 * np.abs(p[:, 0]) / .13) / .008) ** 2) for z in (.93, .985, 1.04, 1.095)); sp = np.exp(-(p[:, 0] / .014) ** 2) * (n[:, 1] > .2) * ss(.9, .95, p[:, 2]) * ss(1.34, 1.28, p[:, 2])
    mouth = np.exp(-((q[:, 2] + .036 - 1.6 * q[:, 0] ** 2 + .004 * np.sin(q[:, 0] * 90)) / .0062) ** 2) * ss(.085, .07, np.abs(q[:, 0])) * (q[:, 1] < -.09); eye = sum(np.exp(-(((q[:, 0] - s * .043) / .021) ** 2 + ((q[:, 2] - .03) / .0125) ** 2)) for s in (1, -1)) * (q[:, 1] < -.05); frown = sum(np.exp(-((np.abs(q[:, 0]) - .012 - .004 * i) / .003) ** 2) for i in (0, 2)) * ss(.055, .08, q[:, 2]) * ss(.12, .09, q[:, 2]) * (q[:, 1] < -.05)
    wr = fbm(p * A([18, 18, 46]), 3); po = fbm(p * 95, 2); vein = ss(.035, .0, np.abs(fbm(p * 11 + 8) - .5)) * (np.abs(p[:, 0]) > .22) * (p[:, 2] > 1.1)
    setverts(b, v + n * (-.011 * ab * np.clip(gr, 0, 1) - .014 * sp + .007 * (wr - .5) + .0035 * (po - .5) + .0035 * vein - .013 * mouth - .022 * eye - .004 * frown)[:, None])
    dk, md, lt = (('2a2c1f', '5b5f3d', '938f66') if not big else ('2b2a26', '6a6650', 'a69f7c')); m = fbm(p * 5.5 + 3)
    c = mix(col(dk), col(md), ss(.18, .62, m * .55 + wr * .45)); c = mix(c, col(lt), ss(.55, .85, po * .4 + m * .6) * .5 + .28 * ((n[:, 1] < -.3) * ss(.84, .95, p[:, 2]) * ss(1.3, 1.2, p[:, 2]) * np.exp(-(p[:, 0] / .2) ** 2))); c = c * (1 - .5 * np.clip(ab * gr + mouth + sp * .6, 0, 1))[:, None]
    c = mix(c, col('7a3b34'), (np.exp(-(q[:, 0] / .05) ** 2 - ((q[:, 2] + .036) / .012) ** 2) * (q[:, 1] < -.12)) * .5); c = mix(c, col('3a2c22'), eye * .9)
    for a_, b_, w_ in (((.05, -.24, 1.3), (.2, -.24, 1.13), .0065), ((-.24, -.2, 1.26), (-.13, -.25, 1.2), .005), ((-.06, -.24, 1.04), (.09, -.25, .97), .005)): d = segdist(p, a_, b_); c = mix(c, col('b58a78') if not big else col('c9b09a'), ss(w_ * 1.6, w_ * .5, d) * .75)
    if big:                                                                              # ochre and black war paint: a hand across the chest, bars on the arms
        x = np.abs(p[:, 0]); bars = (np.sin(x * 95) > .15) * ss(.30, .33, x) * ss(.58, .55, x) * (p[:, 2] > 1.1); rnd = ss(.3, .55, fbm(p * 24 + 5)); c = mix(c, col('8f2f1c'), bars * rnd * .85); st = ss(.022, .012, np.abs(np.abs(p[:, 0]) - .075 - .03 * np.sin(p[:, 2] * 9))) * ss(1.0, 1.04, p[:, 2]) * ss(1.33, 1.28, p[:, 2]) * (n[:, 1] < -.1); c = mix(c, col('8f2f1c'), st * rnd * .85)
    paint(b, c); parts = []
    for s in (1, -1):
        e = ball(off(hd, s * .043, -.096, .03), .0165, seg=14); apply(e); w = verts(e) - off(hd, s * .043, -.096, .03); r = np.hypot(w[:, 0], w[:, 2]); k = mix(col('140a06'), col('e08a22'), ss(.003, .005, r)); paint(e, mix(k, col('d8c8a0'), ss(.0085, .0105, r)), col('d06a10')[None] * (ss(.004, .006, r) * ss(.011, .0085, r) * .5)[:, None]); parts.append(tag(e, 'Head'))
        L = .075 if big else .062; t = limb([off(hd, s * .05, -.15, -.052), off(hd, s * .063, -.178, -.03), off(hd, s * .06, -.18, L - .045)], [.0135, .0115, .002], 10, 4); w = verts(t); paint(t, mix(col('8d7548'), col('eadfbd'), ss(-.05, .01, w[:, 2] - hd[2]))); parts.append(tag(t, 'Head'))
    return b, parts, hd, g
def drape_belt(parts, g, c1, c2, seed, fur=False):
    parts.append(leather(ringband((0, .015, .9), (0, .04, 1), (.215 * g, .19 * g), .062, .016), 'pelvis', '3d2718')); bk = iron(ball((0, -.2 * g, .9), (.05, .02, .042)), 'pelvis', '77705f', .35); parts.append(bk)
    parts.append(rags(0, .01, .9, .54, (.205 * g, .18 * g), (.15, .2), -.62, .62, 18, 9, seed, c1, c2)); parts.append(rags(0, .02, .9, .56, (.21 * g, .19 * g), (.17, .2), 2.5, 3.78, 18, 9, seed + 3, c1, c2))
    for s in (1, -1): parts.append(rags(s * .02, .01, .89, .62, (.215 * g, .19 * g), (.27 * g, .2), s * .75 if s > 0 else -2.3, 2.3 if s > 0 else -.75, 20, 7, seed + 5 + s, c1, c2))
def strap(pts, w=.02, t=.009, c='3d2718', bone='spine_03'):
    o = limb(pts, [w] * len(pts), 8, 5); return leather(o, bone, c)

def make_orc():
    b, parts, hd, g = orc_body(0); drape_belt(parts, g, '3b2f23', '6b5238', 4)
    # the iron jaw: a hammered plate strapped round the chin, tusks through it, rivets
    jaw = fuse([ball(off(hd, 0, -.11, -.058), (.098, .084, .05)), ball(off(hd, 0, -.06, -.062), (.1, .09, .038))], .005, 2); w = verts(jaw); w = w[:, :]; keep = w.copy(); keep[:, 2] = np.minimum(keep[:, 2], hd[2] - .04 + .012 * np.sin(w[:, 0] * 160)); setverts(jaw, keep); parts.append(iron(jaw, 'Head', '6b6e72', .45))
    for k in range(7): a = (k - 3) * .33; parts.append(iron(ball(off(hd, .098 * math.sin(a), -.108 - .083 * math.cos(a) + .01, -.066), .0085, seg=8), 'Head', '9a9890', .1))
    for s in (1, -1): parts.append(strap([off(hd, s * .1, -.05, -.05), off(hd, s * .115, .02, .0), off(hd, s * .08, .09, .05), off(hd, 0, .125, .06)], .011, bone='Head'))
    for i in range(9): parts.append(spike(off(hd, 0, -.07 + i * .027, .168 - .0028 * (i - 3) ** 2), (0, -.25 + i * .12, 1), .062 - .002 * abs(i - 3), .017, 'Head', '17120f', '3a2b22'))       # a stiff black crest
    sp = fuse([ball(off(j('upperarm', 1), .02, 0, .075), (.155, .16, .085), (0, .3, 0)), ball(off(j('upperarm', 1), .1, 0, .035), (.11, .14, .06), (0, .7, 0))], .007, 2); parts.append(iron(sp, 'clavicle_l', '5d5f62', .6)); 
    for q in ((.0, -.05, .15), (.07, .02, .14), (.13, -.03, .1)): parts.append(spike(off(j('upperarm', 1), *q), (q[0] * 2 + .1, q[1], .8), .085, .021, 'clavicle_l', '6b6c6e', 'a9a8a2'))
    parts.append(strap([(.2, -.11, 1.31), (.05, -.235, 1.2), (-.13, -.215, 1.03), (-.2, -.08, .95)])); parts.append(strap([(.2, .07, 1.36), (.05, .2, 1.22), (-.13, .2, 1.05), (-.2, .1, .96)]))
    for s in (1, -1):
        l, h = j('lowerarm', s), j('hand', s); parts.append(leather(ringband(lerp(l, h, .62), h - l, .088, .13, .012), 'lowerarm_l' if s > 0 else 'lowerarm_r', '4a3222'))
        for q in (.42, .8): parts.append(iron(ringband(lerp(l, h, q), h - l, .093 if q < .6 else .082, .018, .012), 'lowerarm_l' if s > 0 else 'lowerarm_r'))
        k, f = j('calf', s), j('foot', s); parts.append(leather(ringband(lerp(k, f, .62), f - k, (.082, .09), .2, .012, wob=.02), 'calf_l' if s > 0 else 'calf_r', '46301f'))
    # a chipped cleaver
    c = lerp(j('hand', -1), j('middle_01', -1), .75) + A([0, 0, -.035]); hn = limb([off(c, 0, .16), off(c, 0, -.1)], [.017, .015], 10, 4); parts.append(leather(hn, 'hand_r', '3a2616')); bl = [(-.1, -.045), (-.1, .03), (-.2, .05), (-.62, .115), (-.72, .06), (-.66, -.06), (-.44, -.075), (-.41, -.045), (-.36, -.08), (-.2, -.07)]
    V = [(c[0] + d, c[1] + y, c[2] + z) for d in (-.006, .006) for y, z in bl]; n = len(bl); F = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]; o = mesh_obj('blade', V, F); bpy.context.view_layer.objects.active = o; mod(o, 'BEVEL', width=.004, segments=1); mod(o, 'TRIANGULATE'); mod(o, 'SUBSURF', subdivision_type='SIMPLE', levels=1); o['keep'] = 1; iron(o, 'hand_r', '8d9093', .4); parts.append(o)
    return b, parts, 'Ironjaw orc', (.8, 1.08), .74

def make_warchief():
    b, parts, hd, g = orc_body(1); drape_belt(parts, g, '4a1d15', '7a3524', 11)
    # a horned beast's skull worn as a helm: brow, snout over the forehead, sockets, teeth
    H = off(hd, 0, 0, .015); sk = [ball(off(H, 0, .02, .085), (.128, .145, .1)), ball(off(H, 0, -.115, .098), (.082, .1, .05), (.3, 0, 0)), ball(off(H, 0, -.2, .066), (.054, .07, .034), (.42, 0, 0))]
    for s in (1, -1): sk += [ball(off(H, s * .085, -.09, .075), (.04, .055, .035)), ball(off(H, s * .115, -.01, .03), (.028, .075, .045)), limb([off(H, s * .09, .02, .15), off(H, s * .14, .03, .165)], [.045, .036], 12, 3)]
    o = fuse(sk, .0052, 3); v, n = verts(o), norms(o); q = v - H; so = sum(np.exp(-(((q[:, 0] - s * .055) / .026) ** 2 + ((q[:, 1] + .125) / .034) ** 2)) for s in (1, -1)) * (n[:, 2] > -.1); no = sum(np.exp(-(((q[:, 0] - s * .017) / .011) ** 2 + ((q[:, 1] + .232) / .026) ** 2)) for s in (1, -1)) * (n[:, 2] > 0); cr = ss(.02, .0, np.abs(fbm(q * 13 + 4) - .5)) * ss(.5, .65, fbm(q * 5)); low = fbm(q * 40, 3)
    setverts(o, v + n * (-.034 * so - .02 * no - .005 * cr + .004 * (low - .5))[:, None]); c = mix(col('8d7a57'), col('ddd0ac'), ss(.3, .7, low * .4 + fbm(q * 7) * .6)); c = mix(c, col('1a120c'), np.clip(so * 1.15 + no, 0, 1)); c = mix(c, col('4a3822'), cr * .8); c = mix(c, col('7c2a18'), ss(.016, .009, np.abs(q[:, 0])) * (n[:, 2] > .2) * ss(.35, .5, fbm(q * 22)) * .8); paint(o, c); parts.append(tag(o, 'Head'))
    for s in (1, -1):
        h0 = off(H, s * .125, .03, .163); t = limb([h0, off(H, s * .215, .04, .185), off(H, s * .3, .0, .25), off(H, s * .315, -.075, .345), off(H, s * .275, -.13, .41)], [.04, .038, .031, .02, .003], 16, 7); w = verts(t); f = fbm(w * 30); u = segdist(w, h0, h0); rg = np.sin(u * 190); setverts(t, w + norms(t) * (.0035 * rg * ss(.3, .1, u))[:, None]); paint(t, mix(mix(col('2a1d14'), col('6b5236'), f), col('d9c79c'), ss(.2, .36, u)) * (.85 + .15 * rg)[:, None]); parts.append(tag(t, 'Head'))
        for k in range(4): parts.append(spike(off(H, s * (.05 + .013 * k), -.205 + .038 * k, .05 - .003 * k), (0, 0, -1), .034 if k else .05, .0085, 'Head'))
    for i in range(12): a = (i - 5.5) * .24; parts.append(rags(0, .04, H[2] + .06, H[2] - .2, (.11, .1), (.15, .16), math.pi + a - .13, math.pi + a + .13, 3, 6, 30 + i, '15110f', '37281e', .02, 'neck_01'))   # hair down the neck
    # shoulders: a skull on one, layered hide and spikes on the other
    u = off(j('upperarm', 1), .03, -.01, .1); sk = [ball(u, (.125, .15, .105)), ball(off(u, .01, -.13, -.035), (.075, .075, .055)), ball(off(u, .07, -.08, -.02), (.035, .05, .035)), ball(off(u, -.055, -.08, -.02), (.035, .05, .035))]; o = fuse(sk, .0055, 3); v, n = verts(o), norms(o); q = v - u; so = sum(np.exp(-(((q[:, 0] - x) / .026) ** 2 + ((q[:, 2] + .005) / .026) ** 2)) for x in (.053, -.036)) * (n[:, 1] < -.2); no = np.exp(-((q[:, 0] - .009) / .013) ** 2 - ((q[:, 2] + .035) / .017) ** 2) * (n[:, 1] < -.2); setverts(o, v + n * (-.04 * so - .02 * no)[:, None]); lo = fbm(q * 26); paint(o, mix(mix(col('7f6c4a'), col('d3c49e'), lo), col('1a120c'), np.clip(so * 1.2 + no, 0, 1))); parts.append(tag(o, 'clavicle_l'))
    for k in range(6): parts.append(spike(off(u, -.032 + k * .017, -.195 + .006 * abs(k - 2.5), -.055), (0, -.1, -1), .032, .007, 'clavicle_l'))
    u = j('upperarm', -1)
    for k in range(3): o = fuse([ball(off(u, -.0 - .062 * k, 0, .085 - .028 * k), (.12 - .008 * k, .165 - .008 * k, .062), (0, -.35 - .25 * k, 0))], .0065, 2); parts.append(iron(o, 'clavicle_r', '55544f', .75)); parts += [spike(off(u, -.01 - .07 * k, y, .142 - .036 * k), (-.45 - .3 * k, y * 1.5, 1), .1, .022, 'clavicle_r') for y in (-.075, .075)]
    parts += [strap([(-.24, -.1, 1.36), (-.06, -.265, 1.2), (.15, -.235, 1.02), (.22, -.08, .95)], .026), strap([(-.24, .1, 1.37), (-.06, .215, 1.22), (.15, .21, 1.04), (.22, .1, .96)], .026)]
    for k in range(5): t = k / 4; c = lerp(A([-.13, -.255, 1.265]), A([.115, -.27, 1.055]), t); parts.append(spike(off(c, 0, -.015, 0), (.1, -.35, -1), .058, .0125, 'spine_03'))                        # claws on the baldric
    for s in (1, -1):
        l, h, sd = j('lowerarm', s), j('hand', s), 'l' if s > 0 else 'r'; parts.append(leather(ringband(lerp(l, h, .58), h - l, .102, .16, .014), 'lowerarm_' + sd, '40281a'))
        for q in (.34, .58, .82): parts.append(iron(ringband(lerp(l, h, q), h - l, .108 if q < .7 else .094, .022, .012), 'lowerarm_' + sd, '6c675c', .6))
        for q in (.42, .7): parts.append(spike(off(lerp(l, h, q), 0, .02, .1), (0, .25, 1), .07, .017, 'lowerarm_' + sd))
        k, f = j('calf', s), j('foot', s); parts.append(leather(ringband(lerp(k, f, .58), f - k, (.092, .1), .24, .014, wob=.02), 'calf_' + sd, '3c2719')); sh_ = fuse([ball(off(lerp(k, f, .42), 0, -.085), (.06, .03, .13))], .006, 1); parts.append(iron(sh_, 'calf_' + sd, '66625a', .6)); parts.append(iron(ball(off(k, 0, -.085, .0), (.06, .036, .06)), 'calf_' + sd, '77716a', .4))
    # trophies on the belt
    for x, z in ((-.13, .8), (.14, .79)):
        c = A([x, -.215 + abs(x) * .25, z]); o = fuse([ball(c, (.043, .046, .046)), ball(off(c, 0, -.018, -.038), (.028, .03, .024))], .004, 2); v = verts(o); q = v - c; so = sum(np.exp(-(((q[:, 0] - s * .017) / .0095) ** 2 + ((q[:, 2] + .004) / .0095) ** 2)) for s in (1, -1)) * (q[:, 1] < -.01); paint(o, mix(mix(col('8f7c58'), col('d9cba6'), fbm(q * 50)), col('1a120c'), np.clip(so * 1.2, 0, 1))); parts.append(tag(o, 'pelvis'))
    # the maul: a tree-thick haft and a basalt head bound in iron
    c = lerp(j('hand', -1), j('middle_01', -1), .75) + A([0, 0, -.045]); hf = limb([off(c, 0, .5), off(c, 0, .1, .006), off(c, 0, -.35), off(c, 0, -.98)], [.026, .024, .027, .034], 14, 7); w = verts(hf); paint(hf, mix(col('2f2015'), col('7a5a3a'), fbm(w * A([50, 6, 50])))); parts.append(tag(hf, 'hand_r')); parts.append(iron(ball(off(c, 0, .51), .042), 'hand_r'))
    for y in (-.12, .0, .12): parts.append(leather(ringband(off(c, 0, y), (0, 1, 0), .026, .07, .007), 'hand_r', '4a2c1a'))
    M = off(c, 0, -.93); o = fuse([ball(off(M, 0, 0, z), (.13, .135, .1)) for z in (-.14, .14)] + [ball(M, (.115, .12, .2)), ball(off(M, .03, .03, .19), (.1, .1, .08)), ball(off(M, -.02, -.03, -.19), (.105, .1, .08))], .0075, 1); v, n = verts(o), norms(o); q = v - M; d1, i1 = cells(q * 9); f = fbm(q * 14); setverts(o, v + n * (.045 * (d1 - .45) + .02 * (f - .5))[:, None]); paint(o, mix(col('2b2a2b'), col('77716a'), f * .6 + i1 * .3) * (.7 + .6 * d1)[:, None]); parts.append(tag(o, 'hand_r'))
    for z in (-.075, .075): parts.append(iron(ringband(off(M, 0, 0, z), (0, 0, 1), (.128, .133), .045, .016), 'hand_r', '6a6862', .55))
    for z in (-1, 1):
        for k in range(5): a = k * 1.2566; parts.append(spike(off(M, .062 * math.cos(a), .062 * math.sin(a), z * .255), (.35 * math.cos(a), .35 * math.sin(a), z), .062, .019, 'hand_r', '55524c', 'a39d8f'))
    return b, parts, 'Warchief Skullcrusher', (.86, 1.08), .72

def make_bones():
    sh = []; hd = off(j('Head'), 0, -.01, .055)
    def bone(a, b, r, kn, kn2=None): m1, m2 = lerp(A(a), A(b), .16), lerp(A(a), A(b), .84); return [limb([a, m1, lerp(A(a), A(b), .5), m2, b], [kn, r * 1.12, r * .86, r * 1.08, kn2 or kn], 12, 4)]
    for s in (1, -1):
        u, l, h = j('upperarm', s), j('lowerarm', s), j('hand', s); sh += bone(u, off(l, 0, 0), .0165, .034, .027) + bone(off(l, 0, -.013), off(h, 0, -.012), .0105, .02, .017) + bone(off(l, 0, .015), off(h, 0, .014), .011, .023, .016); sh += [ball(off(l, 0, .02), .02, seg=12)]
        sh.append(limb([(s * .025, -.105, 1.3), (s * .09, -.09, 1.325), off(u, -s * .02, -.02, .03)], [.013, .0105, .015], 10, 5)); sh.append(ball(off(u, -s * .055, .062, -.05), (.05, .011, .072), (0, s * .3, s * -.25))); sh.append(limb([off(u, -s * .09, .06, .02), off(u, -s * .01, .03, .035)], [.011, .015], 8, 3))
        for i in range(4): a = off(h, s * .012, (i - 1.5) * .017, .003); f = FING[min(i, 2)]; e = j(f + '_01', s) + A([0, (.021 if i == 3 else 0), 0]); sh += bone(a, e, .0068, .0098); p1 = j(f + '_02', s) + A([0, (.023 if i == 3 else 0), 0]); p2 = j(f + '_03', s) + A([0, (.024 if i == 3 else 0), 0]); sh += bone(e, p1, .0066, .0092) + bone(p1, p2, .006, .0084); sh.append(limb([p2, p2 + (p2 - p1) * 1.1], [.0078, .003], 8, 3))
        a, b_, c = j('thumb_01', s), j('thumb_02', s), j('thumb_03', s); sh += bone(off(h, s * .01, -.022), a, .007, .01) + bone(a, b_, .0068, .0095) + bone(b_, c + (c - b_) * .9, .006, .0085); sh.append(ball(off(h, s * .008), (.018, .03, .013)))
        t, k, f = j('thigh', s), j('calf', s), j('foot', s); sh.append(ball(off(t, -s * .012, .0, .01), .03, seg=14)); sh += bone(off(t, s * .02, 0, -.01), k, .02, .034, .037); sh.append(ball(off(k, 0, -.042, .004), (.021, .012, .024))); sh += bone(off(k, 0, -.004, -.02), off(f, 0, -.006, .0), .0165, .034, .023) + bone(off(k, s * .027, .01, -.03), off(f, s * .02, .008, .0), .0085, .015, .015)
        sh += [ball(off(f, 0, .035, -.04), (.02, .04, .024)), ball(off(f, 0, -.03, -.03), (.028, .035, .022))]
        for i in range(4): x = s * (i - 1.4) * .0175; sh += bone(off(f, x * .8, -.05, -.036), off(f, x * 1.4, -.13, -.052), .0068, .0105) + bone(off(f, x * 1.4, -.135, -.052), off(f, x * 1.5, -.2 + abs(i - 1) * .012, -.056), .0062, .0088, .005)
        sh.append(ball((s * .07, .035, .9), (.066, .026, .066), (0, s * .55, s * .5))); sh.append(limb([(s * .115, .03, .945), (s * .1, -.03, .9), (s * .065, -.055, .85), (s * .012, -.06, .815)], [.014, .018, .016, .014], 10, 5)); sh.append(limb([(s * .075, .05, .85), (s * .055, .04, .785), (s * .03, -.02, .785), (s * .015, -.055, .815)], [.018, .016, .012, .012], 10, 5))
        for i in range(9):                                                               # ribs: out from the spine, round and forward to the breastbone
            z = 1.29 - i * .029; w = (.066, .092, .108, .118, .122, .121, .115, .104, .088)[i]; y0 = .045 + .012 * math.sin(i * .5); d = .02 + .0125 * i; F_ = -.1 - .006 * min(i, 4); pts = [(s * .012, y0, z), (s * w * .72, y0 + .03, z - .004), (s * w, -.01, z - d * .55), (s * w * .82, -.085, z - d * 1.05)]
            if i < 7: pts += [(s * w * .4, F_ - .012, z - d * 1.05 + .012 * i * .4), (s * .012, F_ - .013, 1.262 - i * .0205)]
            sh.append(limb(pts, [.0098, .0088, .0082, .0078] + ([.0072, .0078] if i < 7 else []), 9, 6))
    for i in range(18): z = .855 + i * .0262; y = np.interp(z, [.85, .92, 1.0, 1.1, 1.2, 1.3, 1.36], [.05, .035, .03, .045, .055, .02, -.02]); sh.append(ball((0, y, z), (.021 - .0004 * i, .019, .0122), seg=14)); sh.append(limb([(0, y + .012, z), (0, y + .043, z - .011)], [.0082, .0045], 7, 2)); sh.append(limb([(-.031, y + .012, z), (.031, y + .012, z)], [.005, .005], 7, 2))
    sh += [limb([(0, -.112, 1.285), (0, -.122, 1.2), (0, -.122, 1.12)], [.0165, .0115, .007], 10, 4), ball((0, .06, .87), (.045, .024, .05))]
    # the skull and a separate jaw
    cr = [ball(off(hd, 0, .012, .09), (.079, .098, .083)), ball(off(hd, 0, -.05, .1), (.07, .045, .06)), ball(off(hd, 0, -.068, .03), (.05, .035, .042)), ball(off(hd, 0, -.088, .0), (.037, .024, .02)), ball(off(hd, 0, -.09, .074), (.062, .018, .012)), ball(off(hd, 0, -.099, .052), (.011, .014, .02))]
    for s in (1, -1): cr += [ball(off(hd, s * .055, -.06, .036), (.02, .026, .013)), limb([off(hd, s * .066, -.055, .038), off(hd, s * .075, -.01, .034), off(hd, s * .068, .03, .035)], [.0095, .007, .009], 8, 4)]
    sk = fuse(cr, .004, 3); v, n = verts(sk), norms(sk); q = v - hd; so = sum(np.exp(-(np.abs((q[:, 0] - s * .032) / .0205) ** 2.6 + np.abs((q[:, 2] - .05 + s * q[:, 0] * .12) / .0175) ** 2.6)) for s in (1, -1)) * (q[:, 1] < -.03); no = np.exp(-((np.abs(q[:, 0]) - .006 - .28 * np.clip(.036 - q[:, 2], 0, .03)) / .0055) ** 2 - ((q[:, 2] - .022) / .0125) ** 2) * (q[:, 1] < -.05); te = ss(.0, .5, np.sin(q[:, 0] * 420)) * ss(-.004, -.008, q[:, 2]) * (q[:, 1] < -.06); cr_ = ss(.013, .0, np.abs(fbm(q * 16 + 21) - .5)) * ss(.5, .62, fbm(q * 6 + 2)) * (q[:, 2] > .06); tm = sum(np.exp(-(((q[:, 1] + .02) / .035) ** 2 + ((q[:, 2] - .07) / .03) ** 2)) * (s * q[:, 0] > .05) for s in (1, -1)); lo = fbm(q * 34)
    setverts(sk, v + n * (-.034 * so - .018 * no - .005 * te - .005 * cr_ - .009 * tm + .003 * (lo - .5))[:, None]); c = mix(col('80704e'), col('d5c7a1'), ss(.25, .75, lo * .45 + fbm(q * 8) * .55)); c = mix(c, col('120c08'), np.clip(so * 1.25 + no * 1.2, 0, 1)); c = mix(c, col('41321f'), np.clip(te * .75 + cr_ * .9 + tm * .25, 0, 1)); c = mix(c, col('5d6b38'), ss(.56, .74, fbm(q * 9 + 40)) * (n[:, 2] > .1) * .55); paint(sk, c, col('3fc8d8')[None] * (np.clip(so * 1.4 - .75, 0, 1) * .0)[:, None]); parts = [tag(sk, 'Head')]
    jw = fuse([limb([off(hd, s * .062, -.012, .02), off(hd, s * .06, -.02, -.025), off(hd, s * .042, -.07, -.05), off(hd, 0, -.1, -.052)], [.0105, .0135, .0135, .0145], 10, 6) for s in (1, -1)] + [ball(off(hd, 0, -.088, -.034), (.034, .021, .013))], .004, 2); q = verts(jw) - hd; te = ss(.0, .5, np.sin(q[:, 0] * 420)) * ss(-.036, -.03, q[:, 2]) * (q[:, 1] < -.05); paint(jw, mix(mix(col('80704e'), col('cdbf98'), fbm(q * 30)), col('41321f'), te * .8)); parts.append(tag(jw, 'Head'))
    for s in (1, -1): e = ball(off(hd, s * .031, -.048, .05), .0088, seg=10); paint(e, col('bff4f2'), col('49d2dc')); parts.append(tag(e, 'Head'))
    b = fuse(sh, .0048, 2); v, n = verts(b), norms(b); p = v.copy(); lo = fbm(p * 34); st = fbm(p * A([16, 16, 16]) + 5); setverts(b, v + n * (.0035 * (lo - .5))[:, None]); c = mix(col('6d5c3f'), col('cfc09a'), ss(.2, .75, lo * .4 + st * .6)); c = mix(c, col('4d3a26'), ss(.55, .75, fbm(p * 9 + 12)) * .7); c = mix(c, col('566232'), ss(.58, .74, fbm(p * 7 + 40)) * (n[:, 2] > 0) * .6); paint(b, c)
    # what is left of a soldier: mail collar, one pauldron, a rotten tabard, a notched sword
    parts.append(rags(0, .02, .93, .5, (.125, .1), (.13, .15), -.55, .55, 14, 9, 3, '2a2620', '5b4c3a')); parts.append(rags(0, .03, .93, .55, (.125, .1), (.13, .13), 2.55, 3.75, 14, 8, 8, '2a2620', '5b4c3a')); parts.append(leather(ringband((0, .015, .925), (0, 0, 1), (.128, .1), .04, .01), 'pelvis', '3a2718')); parts.append(iron(ball((0, -.095, .925), (.027, .012, .024), seg=14), 'pelvis', '7b725a', .5))
    u = j('upperarm', 1)
    for k in range(3): parts.append(iron(fuse([ball(off(u, .012 + .034 * k, 0, .035 - .015 * k), (.062 - .004 * k, .07 - .004 * k, .032), (0, .3 + .22 * k, 0))], .0048, 1), 'upperarm_l' if k else 'clavicle_l', '5a5c5e', .75))
    parts.append(rags(0, .0, 1.345, 1.2, (.085, .07), (.17, .135), -3.05, 3.05, 40, 6, 21, '241f1b', '4f4336', .06, 'spine_03'))
    c = lerp(j('hand', -1), j('middle_01', -1), .78) + A([0, 0, -.02]); parts.append(leather(limb([off(c, 0, .07), off(c, 0, -.055)], [.0115, .011], 9, 3), 'hand_r', '33231a')); parts.append(iron(ball(off(c, 0, .083), .018, seg=12), 'hand_r')); parts.append(iron(limb([off(c, 0, -.062, -.075), off(c, 0, -.066), off(c, 0, -.062, .075)], [.009, .012, .009], 8, 3), 'hand_r'))
    ys = np.linspace(-.07, -.72, 22); r_ = np.random.default_rng(5); V, F = [], []
    for i, y in enumerate(ys): w = .029 * (1 - .25 * i / 21) * (1 if i < 20 else .55 if i == 20 else .08); nk = r_.random() * .008; V += [(c[0], c[1] + y, c[2] + w - nk), (c[0] + .009, c[1] + y, c[2]), (c[0], c[1] + y, c[2] - w + nk * .6), (c[0] - .009, c[1] + y, c[2])]
    for i in range(21):
        for k in range(4): F.append((i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k))
    F += [(3, 2, 1, 0), (84, 85, 86, 87)]; sw = fuse([mesh_obj('sword', V, F)], .0042, 1); parts.append(iron(sw, 'hand_r', '92969a', .5))
    return b, parts, 'Restless bones', (.85, 1.12), .85

def make_raider():
    sh = []; hd = off(j('Head'), 0, -.01, .055)
    sh += [ball((0, .035, .86), (.145, .115, .11)), ball((0, .01, 1.0), (.135, .108, .15)), ball((0, .005, 1.18), (.17, .125, .14)), limb([(0, .02, 1.28), (0, -.03, 1.36), off(hd, 0, 0, .02)], [.075, .055, .052], 14, 4), ball(off(hd, 0, -.0, .065), (.082, .1, .1)), ball(off(hd, 0, -.045, .01), (.06, .06, .06))]
    for s in (1, -1):
        u, l, h = j('upperarm', s), j('lowerarm', s), j('hand', s); sh.append(limb([off(u, -s * .05), u, lerp(u, l, .5), l], [.075, .07, .062, .05], 14, 5)); sh.append(limb([l, lerp(l, h, .35), h], [.05, .05, .034], 14, 5)); hand(s, .042, .0155, sh)
        t, k, f = j('thigh', s), j('calf', s), j('foot', s); sh.append(limb([off(t, 0, 0, .04), lerp(t, k, .4), lerp(t, k, .85), k], [.1, .105, .09, .07], 16, 5)); sh.append(limb([k, lerp(k, f, .25), lerp(k, f, .6), off(f, 0, 0, .02)], [.075, .078, .054, .046], 14, 5)); sh += [ball(off(f, 0, -.065, -.03), (.047, .115, .04)), ball(off(f, 0, .02, -.02), (.042, .05, .05))]
    b = fuse(sh, .0065, 5); v, n = verts(b), norms(b); p = v.copy(); x = np.abs(p[:, 0]); q = p - hd
    leg = ss(.86, .8, p[:, 2]); arm = ss(.17, .2, x) * (p[:, 2] > 1.1); hnd = ss(abs(j('hand')[0]) - .03, abs(j('hand')[0]) - .01, x); shin = ss(.42, .38, p[:, 2]); wrap = np.clip(shin * (p[:, 2] > .1) + arm * ss(.38, .4, x) * (1 - hnd), 0, 1); ax = np.where(arm > .5, p[:, 0] + .35 * p[:, 1] * np.sign(p[:, 0]), p[:, 2] + .3 * p[:, 0]); bd = np.sin(ax * 190 + 2 * fbm(p * 9)); head = (p[:, 2] > hd[2] - .06) & (x < .12)
    fold = fbm(p * A([20, 20, 7]) + 3); fd = np.sin((p[:, 0] * 46 + p[:, 1] * 30 + 6 * fold)) * (1 - wrap) * (leg * .8 + arm * .5); setverts(b, v + n * (.004 * wrap * ss(-.6, .5, bd) + .006 * fd + .006 * (fold - .5))[:, None])
    c = mix(col('5e4a34'), col('9a7f5a'), fold); c = mix(c, mix(col('3f3429'), col('6a5842'), fold), leg * (1 - shin)); c = mix(c, mix(col('8c7859'), col('c9b48c'), fbm(p * 30)) * (.62 + .38 * ss(-.8, .2, bd))[:, None], wrap); c = mix(c, mix(col('6b432b'), col('a4714c'), fbm(p * 25)), hnd); c = mix(c, col('35241a'), (p[:, 2] < .1) * .9); c = mix(c, mix(col('6b432b'), col('a4714c'), fbm(p * 25)), head * 1.); paint(b, c); parts = []
    # hood, face cloth, brass goggles
    o = fuse([ball(off(hd, 0, .02, .075), (.108, .122, .125)), ball(off(hd, 0, .075, .0), (.1, .085, .12)), ball(off(hd, 0, .02, -.055), (.125, .115, .06))], .006, 3); v, n = verts(o), norms(o); q = v - hd; op = np.exp(-((q[:, 0] / .066) ** 4 + ((q[:, 2] - .055) / .066) ** 4)) * (q[:, 1] < -.0); fo = np.sin(q[:, 2] * 85 + 40 * np.abs(q[:, 0]) + 5 * fbm(q * 9)); setverts(o, v + n * (.004 * fo)[:, None] + op[:, None] * A([0, .075, 0])); paint(o, mix(mix(col('5a2f20'), col('9c5a38'), fbm(q * 22) * .6 + .25 * fo + .1), col('1c100b'), op * .8)); parts.append(tag(o, 'Head'))
    o = fuse([ball(off(hd, 0, -.055, .0), (.072, .062, .052)), ball(off(hd, 0, -.03, -.045), (.085, .075, .045))], .0055, 3); q = verts(o) - hd; fo = np.sin(q[:, 2] * 140 + 30 * q[:, 0] ** 2 * 20); setverts(o, verts(o) + norms(o) * (.003 * fo)[:, None]); paint(o, mix(col('7c6a4e'), col('c4ad84'), fbm(q * 25) * .7 + .2 * fo)); parts.append(tag(o, 'Head'))
    for s in (1, -1): g_ = off(hd, s * .034, -.098, .062); parts.append(iron(ringband(g_, (s * .25, -1, 0), .021, .026, .008, 20), 'Head', '94733c', .15)); e = ball(off(g_, 0, -.004), (.02, .009, .02), seg=14); w = verts(e) if False else None; paint(e, col('241a10'), col('6b3a08') * .35); parts.append(tag(e, 'Head'))
    parts.append(strap([off(hd, -.09, -.05, .062), off(hd, -.05, -.095, .064), off(hd, .05, -.095, .064), off(hd, .09, -.05, .062)], .009, bone='Head'))
    parts.append(rags(0, .02, 1.36, 1.02, (.1, .085), (.27, .2), -3.1, 3.1, 60, 10, 14, '5a2f20', '97573a', .07, 'spine_03')); parts.append(rags(0, .02, .95, .42, (.145, .12), (.19, .19), -.7, .7, 22, 11, 5, '6b5840', 'a89068')); parts.append(rags(0, .03, .95, .4, (.145, .12), (.2, .2), 2.3, 3.98, 24, 11, 9, '6b5840', 'a89068'))
    parts.append(leather(ringband((0, .012, .95), (0, 0, 1), (.146, .12), .055, .012), 'spine_01', '3f2919')); parts.append(iron(ball((0, -.118, .95), (.03, .012, .026), seg=14), 'spine_01', '94733c', .2)); parts.append(strap([(-.13, -.07, 1.32), (.0, -.14, 1.17), (.12, -.1, 1.0)], .016)); parts.append(leather(ball((.13, -.06, .9), (.045, .035, .055)), 'pelvis', '54371f')); parts.append(leather(ball((-.14, -.03, .9), (.035, .035, .05)), 'pelvis', '4a301c'))
    qv = limb([(.02, .15, 1.36), (-.07, .165, 1.02)], [.043, .036], 12, 4); parts.append(leather(qv, 'spine_03', '46301e'))
    for k in range(4): a = A([.02 + (k - 1.5) * .017, .15 + .014 * (k % 2), 1.36]); parts.append(tag(paint(limb([a, off(a, .02, .0, .16 + .02 * k)], [.0055, .0055], 6, 2), col('8a6b42')), 'spine_03')); parts.append(iron(limb([off(a, .02, 0, .16 + .02 * k), off(a, .028, 0, .25 + .02 * k)], [.013, .001], 6, 2), 'spine_03'))
    c = lerp(j('hand', -1), j('middle_01', -1), .78) + A([0, 0, -.022]); parts.append(tag(paint(limb([off(c, 0, .55), off(c, 0, 0, .004), off(c, 0, -.62)], [.0105, .0115, .0105], 8, 6), col('7a5a38')), 'hand_r')); parts.append(iron(limb([off(c, 0, -.6), off(c, 0, -.68), off(c, 0, -.88)], [.013, .03, .001], 8, 4), 'hand_r', '85827a', .3)); parts.append(leather(limb([off(c, 0, -.55), off(c, 0, -.62)], [.017, .017], 8, 2), 'hand_r', '7b2f1c'))
    for k in range(3): parts.append(rags(c[0], c[1] - .57, c[2], c[2] - .13 - .02 * k, (.006, .012), (.012, .03), k * 2.1, k * 2.1 + 1, 3, 5, 50 + k, '6b2416', 'a8442a', .1, 'hand_r'))
    return b, parts, 'Sandscar raider', (.86, 1.06), .84

def make_wraith(lord=False):
    hd = off(j('Head'), 0, -.015, .055); sh = [ball((0, .02, 1.2), (.15, .1, .13)), ball((0, .02, 1.02), (.11, .085, .12)), limb([(0, .02, 1.28), (0, -.03, 1.36), off(hd, 0, 0, .0)], [.06, .04, .04], 12, 4)]
    for s in (1, -1):
        u, l, h = j('upperarm', s), j('lowerarm', s), j('hand', s); sh.append(limb([off(u, -s * .06), u, lerp(u, l, .5), l, lerp(l, h, .7)], [.075, .066, .06, .068, .085], 16, 6))       # sleeves that widen to the wrist
        sh.append(limb([lerp(l, h, .55), h], [.024, .02], 10, 3)); hand(s, .03, .0105, sh)
    b = fuse(sh, .006, 4); v, n = verts(b), norms(b); p = v.copy(); x = np.abs(p[:, 0]); f = fbm(p * A([30, 18, 18]) + 3); fd = np.sin(p[:, 0] * 60 + 7 * f); sk = ss(abs(j('hand')[0]) - .075, abs(j('hand')[0]) - .055, x); setverts(b, v + n * ((.007 * fd + .01 * (f - .5)) * (1 - sk))[:, None])
    c1, c2 = ('15161d', '3d4150') if not lord else ('1c1118', '4c2f3c'); c = mix(mix(col(c1), col(c2), ss(.25, .8, f * .7 + .15 * fd + .15)), mix(col('4f5a54'), col('a9b3a4'), fbm(p * 40)), sk); paint(b, c); parts = []
    # the hood, and nothing much inside it
    o = fuse([ball(off(hd, 0, .015, .08), (.115, .13, .135)), ball(off(hd, 0, .085, .03), (.1, .085, .13)), ball(off(hd, 0, -.06, .16), (.055, .085, .05), (.35, 0, 0)), ball(off(hd, 0, .02, -.06), (.135, .12, .07))], .006, 3); v, n = verts(o), norms(o); q = v - hd; op = np.exp(-((q[:, 0] / .068) ** 4 + ((q[:, 2] - .045) / .088) ** 4)) * (q[:, 1] < .0); fo = np.sin(np.arctan2(q[:, 0], q[:, 2] - .05) * 11 + 5 * fbm(q * 9)); setverts(o, v + n * (.005 * fo)[:, None] + op[:, None] * A([0, .11, 0])); paint(o, mix(mix(col(c1), col(c2), fbm(q * 22) * .6 + .2 * fo + .1), col('050609'), op)); parts.append(tag(o, 'Head'))
    sk_ = fuse([ball(off(hd, 0, -.01, .07), (.062, .06, .07)), ball(off(hd, 0, -.045, .02), (.04, .032, .04)), ball(off(hd, 0, -.05, -.022), (.03, .024, .02))], .0042, 2); v, n = verts(sk_), norms(sk_); q = v - hd; so = sum(np.exp(-(((q[:, 0] - s * .026) / .0165) ** 2 + ((q[:, 2] - .05) / .015) ** 2)) for s in (1, -1)) * (q[:, 1] < -.03); no = np.exp(-(q[:, 0] / .008) ** 2 - ((q[:, 2] - .022) / .012) ** 2) * (q[:, 1] < -.03); mo = ss(.0, .5, np.sin(q[:, 0] * 440)) * ss(.013, .006, np.abs(q[:, 2] + .006)) * (q[:, 1] < -.03); setverts(sk_, v + n * (-.026 * so - .013 * no - .005 * mo)[:, None]); lo = fbm(q * 38); gl = '58d8c8' if not lord else 'e0523a'; paint(sk_, mix(mix(col('48504a'), col('b9c0ae'), lo), col('07080a'), np.clip(so * 1.3 + no + mo * .7, 0, 1)), col(gl)[None] * (ss(.3, .9, so) * .5)[:, None]); parts.append(tag(sk_, 'Head'))
    for s in (1, -1): e = ball(off(hd, s * .026, -.05, .05), .0085, seg=10); paint(e, col('e8fff8') if not lord else col('fff0d8'), col(gl)); parts.append(tag(e, 'Head'))
    # the shroud: three torn layers trailing away to nothing
    for k, (z1, r1, sd) in enumerate(((.12, .27, 3), (.3, .3, 9), (.55, .29, 17))): o = rags(0, .03, 1.12 - .02 * k, z1, (.12 + .012 * k, .095 + .012 * k), (r1, r1 * .85), -3.13, 3.13, 54, 16, sd, c1, c2, .13, 'shroud'); parts.append(o)
    parts.append(rags(0, .0, 1.36, 1.05, (.1, .085), (.24, .17), -3.1, 3.1, 60, 9, 31, c1, c2, .09, 'spine_03'))
    for s in (1, -1):
        l, h = j('lowerarm', s), j('hand', s)
        for k in range(5): c = lerp(l, h, .15 + .16 * k); parts.append(rags(c[0], c[1], c[2] - .04, c[2] - .26 - .05 * (k % 3) - .02 * k, (.045, .05), (.05, .06), k * 1.3, k * 1.3 + 1.5, 6, 7, 60 + k + (9 if s > 0 else 0), c1, c2, .15, 'lowerarm_l' if s > 0 else 'lowerarm_r'))
    # grave chains, and what they hold
    ch = '6d6a60'
    for i in range(22): a = -2.6 + i * .25; parts.append(iron(ringband((.2 * math.sin(a) * .8, .0 - .15 * math.cos(a), 1.2 - .11 * math.cos(a) - (.0 if i % 2 else .004)), (math.cos(a), math.sin(a), .3 if i % 2 else -2), (.013, .009), .006, .005, 7), 'spine_03', ch, .5))
    parts.append(iron(fuse([ball((0, -.175, 1.06), (.032, .014, .045)), ball((0, -.18, 1.085), (.014, .02, .014))], .004, 1), 'spine_03', '8c7a4a', .2))
    if lord:
        for i in range(9): a = (i - 4) * .42; parts.append(spike(off(hd, .118 * math.sin(a), .015 - .125 * math.cos(a), .125), (math.sin(a) * .35, -math.cos(a) * .35, 1), .12 + .06 * (i % 2 == 0), .013, 'Head', '2c2422', '8a7c6c'))
        cr = ringband(off(hd, 0, .015, .125), (0, 0, 1), (.114, .128), .03, .01); parts.append(iron(cr, 'Head', '6b5a3a', .25)); c = lerp(j('hand', -1), j('middle_01', -1), .75) + A([0, 0, -.02])
        w = limb([off(c, 0, .62), off(c, 0, 0, .01), off(c, 0, -.78)], [.014, .0145, .013], 9, 7); paint(w, mix(col('231a14'), col('55402c'), fbm(verts(w) * 30))); parts.append(tag(w, 'hand_r')); V, F = [], []
        for i in range(17): t = i / 16; a = t * 1.75; R_ = .56; y = -.74 - .05 * math.sin(a * 1.4); cx, cz = -R_ * math.sin(a), R_ * (1 - math.cos(a)) * .75; wd = .085 * (1 - t) ** .6 + .002; V += [(c[0] + .006 * (1 - t), c[1] + y + wd * .2, c[2] + cx), (c[0], c[1] + y - wd - cz * .0, c[2] + cx - cz * .0), (c[0] - .006 * (1 - t), c[1] + y + wd * .2, c[2] + cx)]
        V = [(x_, y_ + .55 * (abs(z_ - c[2]) / .56) ** 2.2 * .56, z_) for x_, y_, z_ in V]
        for i in range(16):
            for k in range(3): F.append((i * 3 + k, i * 3 + (k + 1) % 3, i * 3 + 3 + (k + 1) % 3, i * 3 + 3 + k))
        F += [(2, 1, 0), (48, 49, 50)]; o = mesh_obj('scythe', V, F); o['keep'] = 1; parts.append(iron(o, 'hand_r', '9aa0a6', .25))
    return b, parts, 'Skullwraith' if lord else 'Wailing spirit', (.9, 1.3), .9
def make_wraithlord(): return make_wraith(True)

def make_cactus():
    hd = off(j('Head'), 0, .0, .0); sh = [limb([(0, .02, .74), (0, .02, .95), (0, .01, 1.2), (0, -.01, 1.42), (0, -.02, 1.56), (0, -.02, 1.66)], [.17, .215, .23, .21, .17, .09], 28, 7)]; ax = []
    for s in (1, -1):
        u, l, h = j('upperarm', s), j('lowerarm', s), j('hand', s); sh.append(limb([off(u, -s * .06), lerp(u, l, .5), l, lerp(l, h, .5), h, off(h, s * .13), off(h, s * .2)], [.085, .098, .1, .108, .105, .085, .045], 22, 6)); ax.append((u, off(h, s * .2)))
        t, k, f = j('thigh', s), j('calf', s), j('foot', s); sh.append(limb([off(t, 0, 0, .05), lerp(t, k, .5), k, lerp(k, f, .6), off(f, 0, 0, -.02)], [.11, .115, .1, .098, .1], 20, 6))
        for q in range(4): a = s * (q * .95 - .12); e = off(f, .17 * math.sin(a), -.19 * math.cos(a), -.062); sh.append(limb([off(f, 0, 0, .02), lerp(off(f, 0, 0, -.03), e, .55), e], [.055, .036, .01], 9, 4))   # roots for feet
    b = fuse(sh, .0072, 3); v, n = verts(b), norms(b); p = v.copy(); arm = (np.abs(p[:, 0]) > .24) & (p[:, 2] > 1.05); leg = p[:, 2] < .74; cx = np.where(leg, np.sign(p[:, 0]) * j('thigh')[0], 0); an = np.where(arm, np.arctan2(p[:, 1] - .03, p[:, 2] - 1.266), np.arctan2(p[:, 0] - cx, p[:, 1] - .03)); N = np.where(arm | leg, 9, 15); rib = np.cos(an * N); m = fbm(p * 7 + 3); po = fbm(p * 60, 2)
    q = p - A([0, 0, 1.36]); fr = (n[:, 1] < -.15) & ~arm; mz = q[:, 2] + .035 - 2.4 * q[:, 0] ** 2; mouth = np.exp(-(mz / .021) ** 2) * ss(.125, .1, np.abs(q[:, 0])) * fr; teeth = ss(.2, .8, np.sin(q[:, 0] * 150)) * np.exp(-(mz / .03) ** 2) * ss(.125, .1, np.abs(q[:, 0])) * fr; eye = sum(np.exp(-(((q[:, 0] - s * .072) / .033) ** 2 + ((q[:, 2] - .07 - .35 * (s * q[:, 0] - .072)) / .019) ** 2)) for s in (1, -1)) * fr; brow = sum(np.exp(-(((q[:, 0] - s * .075) / .05) ** 2 + ((q[:, 2] - .108 - .45 * (s * q[:, 0] - .072)) / .015) ** 2)) for s in (1, -1)) * fr; calm = 1 - np.clip(mouth * 1.5 + eye * 1.5, 0, 1)
    setverts(b, v + n * (.0135 * rib * calm + .012 * (m - .5) + .003 * (po - .5) - .055 * mouth - .035 * eye + .026 * brow)[:, None])
    c = mix(col('263323'), col('6b7a4c'), ss(-.9, .9, rib) * .75 + .25 * m); c = mix(c, col('a89a66'), ss(.6, .8, fbm(p * 5 + 20)) * .6); c = mix(c, mix(col('54432e'), col('8a7350'), po), ss(.4, .1, p[:, 2] + (m - .5) * .25)); c = mix(c, col('1a0f0a'), np.clip(mouth * 1.4 + eye * 1.2, 0, 1)); c = mix(c, col('c9b27c'), np.clip(teeth - mouth * .55, 0, 1) * .7); scar = ss(.62, .72, fbm(p * 13 + 9)); c = mix(c, col('7a6a48'), scar * .6); paint(b, c); parts = []
    for s in (1, -1): e = ball((s * .072, -.182, 1.43), .017, seg=12); w = None; paint(e, col('f0a030'), col('e87a18') * .8); e['bone'] = 'Head'; parts.append(e)
    # spines in tufts along the crests
    vv, nn = verts(b), norms(b); r_ = np.random.default_rng(3); cand = np.nonzero((rib > .82) & (calm > .9) & (p[:, 2] > .16) & ~((p[:, 2] < .8) & (np.abs(p[:, 0]) < .12)))[0]; r_.shuffle(cand); took, V, F = [], [], []
    for i in cand:
        if len(took) >= 230: break
        if took and min(np.sum((vv[took] - vv[i]) ** 2, 1)) < .052 ** 2: continue
        took.append(i)
        for k in range(3):
            d = nn[i] + r_.normal(0, .42, 3); d /= np.linalg.norm(d); a = np.cross(d, [.3, .5, .8]); a /= np.linalg.norm(a); c_ = np.cross(d, a); m0 = len(V); L = .045 + .04 * r_.random()
            for g in range(3): V.append(vv[i] + (a * math.cos(g * 2.094) + c_ * math.sin(g * 2.094)) * .0042)
            V.append(vv[i] + d * L); F += [(m0, m0 + 1, m0 + 3), (m0 + 1, m0 + 2, m0 + 3), (m0 + 2, m0, m0 + 3)]
    o = mesh_obj('spines', V, F); o['keep'] = 1; o['auto'] = 1; paint(o, col('dccb9c')); parts.append(o)
    for i in range(7): a = i * .9; parts.append(tag(paint(limb([(0, -.02, 1.69), (.045 * math.cos(a), -.02 + .045 * math.sin(a), 1.73), (.085 * math.cos(a), -.02 + .085 * math.sin(a), 1.735)], [.012, .021, .004], 8, 3), col('b04a3c') if i % 2 else col('c8705a')), 'Head'))
    parts.append(tag(paint(ball((0, -.02, 1.705), (.026, .026, .03), seg=12), col('d9b050')), 'Head'))
    # a dead traveller's belongings
    parts.append(strap([(-.2, -.1, 1.27), (-.03, -.238, 1.12), (.16, -.17, .95), (.2, .02, .88)], .018, bone='spine_02')); parts.append(leather(ball((.2, -.09, .87), (.06, .05, .07)), 'pelvis', '6b4a2c'))
    return b, parts, 'Spined cactoro', (.85, 1.15), .8

# ------------------------------------------------------------------ Frostpeak
def brute(g, belly=1., neck=True):                                       # a heavy body without a head: torso, arms, legs, hands, feet
    sh = [ball((0, .04, .86), (.215 * g, .175 * g, .13)), ball((0, .0, .985), (.225 * g * belly, .195 * g * belly, .16)), ball((0, .02, 1.13), (.28 * g, .19 * g, .17)), ball((0, .045, 1.23), (.33 * g, .175 * g, .15))]
    for s in (1, -1):
        u, l, h = j('upperarm', s), j('lowerarm', s), j('hand', s); t, k, f = j('thigh', s), j('calf', s), j('foot', s)
        sh += [ball((s * .14 * g, -.115 * g, 1.215), (.16 * g, .1, .11), (0, s * -.25, 0)), ball((s * .11, .02, 1.36), (.16 * g, .1, .09), (0, s * .5, 0)), ball(off(u, s * -.01, 0, .02), (.145 * g, .145 * g, .13 * g)), limb([off(u, s * -.04), lerp(u, l, .35), lerp(u, l, .7), l], [.11 * g, .118 * g, .1 * g, .082 * g], 18, 6), limb([l, lerp(l, h, .3), lerp(l, h, .7), h], [.082 * g, .108 * g, .088 * g, .064 * g], 18, 6)]
        hand(s, .07 * g, .027 * g, sh); sh += [limb([off(t, s * .01, 0, .03), lerp(t, k, .35), lerp(t, k, .75), off(k, 0, -.01)], [.14 * g, .136 * g, .104 * g, .088 * g], 18, 6), limb([k, lerp(k, f, .3), lerp(k, f, .75), off(f, 0, .0, .02)], [.088 * g, .094 * g, .068 * g, .064 * g], 16, 6), ball(off(f, 0, -.07, -.035), (.08 * g, .14, .048)), ball(off(f, 0, .015, -.03), (.06, .064, .05))]
        for q in range(3): sh.append(ball(off(f, s * (q - 1) * .05, -.19 + .012 * abs(q - .6), -.05), (.031, .046, .028)))
    if neck: sh.append(limb([(0, .03, 1.3), (0, -.03, 1.38), off(j('Head'), 0, -.01, .03)], [.16, .125, .1], 18, 5))
    return sh
def locks(b, ok, n, L, w, c1, c2, seed, gap, drop=.95, bend=.4):         # shaggy fur: tapered tufts that lie down the body, and give it its outline
    v, nn = verts(b), norms(b); r_ = np.random.default_rng(seed); cand = np.nonzero(ok)[0]; r_.shuffle(cand); took, V, F, T_ = [], [], [], []
    for i in cand:
        if len(took) >= n: break
        if took and min(np.sum((v[took] - v[i]) ** 2, 1)) < gap ** 2: continue
        took.append(i); d = nn[i] * .55 + A([0, 0, -drop]) + r_.normal(0, .1, 3); d /= np.linalg.norm(d); a = np.cross(d, nn[i] + A([.01, .02, .03])); a /= np.linalg.norm(a); l_ = L * (.7 + .6 * r_.random()); w_ = w * (.8 + .5 * r_.random()); o = v[i] - nn[i] * .012; m = o + d * l_ * .5 + nn[i] * l_ * bend * .35; e = o + d * l_ - nn[i] * l_ * bend * .12 + a * r_.normal(0, .1) * l_; k = len(V)
        V += [o - a * w_, o + nn[i] * w_ * .9, o + a * w_, m - a * w_ * .72, m + nn[i] * w_ * .6, m + a * w_ * .72, e]; T_ += [0, 0, 0, .5, .5, .5, 1]
        F += [(k, k + 1, k + 4, k + 3), (k + 1, k + 2, k + 5, k + 4), (k + 2, k, k + 3, k + 5), (k + 3, k + 4, k + 6), (k + 4, k + 5, k + 6), (k + 5, k + 3, k + 6)]
    o = mesh_obj('fur', V, F); o['keep'] = 1; o['auto'] = 1; t = A(T_); w = verts(o); paint(o, mix(col(c1), col(c2), np.clip(t * .8 + .35 * (fbm(w * 8 + 3) - .35), 0, 1))); return o
def make_yeti(kid=False):
    g = .98 if kid else 1.1; hd = off(j('Head'), 0, -.05, .05); k_ = 1.18 if kid else 1.; sh = brute(g, 1.12 if kid else 1.05)
    sh += [ball(off(hd, 0, .01, .075), (.125 * k_, .135 * k_, .135 * k_)), ball(off(hd, 0, -.085, .0), (.098 * k_, .095, .085)), ball(off(hd, 0, -.1, .085), (.105 * k_, .045, .03)), ball(off(hd, 0, -.17, .042), (.036, .024, .024)), ball(off(hd, 0, -.09, -.06), (.085 * k_, .078, .045)), ball((0, .13, 1.27), (.27 * g, .16, .19))]
    b = fuse(sh, .0075, 4); v, n = verts(b), norms(b); p = v.copy(); q = p - hd; x = np.abs(p[:, 0]); hx = j('hand')[0]
    face = np.exp(-((q[:, 0] / (.088 * k_)) ** 4 + ((q[:, 2] - .012) / .098) ** 4)) * (q[:, 1] < -.05); skin = np.clip(face + ss(hx - .06, hx - .02, x) + ss(.1, .06, p[:, 2]) * (p[:, 1] < -.03) + np.exp(-((x - .1) / .1) ** 2 - ((p[:, 2] - 1.2) / .07) ** 2) * (n[:, 1] < -.55) * .9, 0, 1)
    mouth = np.exp(-((q[:, 2] + .04 - 2.2 * q[:, 0] ** 2) / .011) ** 2) * ss(.085, .07, np.abs(q[:, 0])) * (q[:, 1] < -.1); eye = sum(np.exp(-(((q[:, 0] - s * .047) / .023) ** 2 + ((q[:, 2] - .052) / .014) ** 2)) for s in (1, -1)) * (q[:, 1] < -.05); wr = fbm(p * A([22, 22, 52]), 3); po = fbm(p * 80, 2); fr = fbm(p * A([34, 34, 9]), 3); fs = np.sin(p[:, 0] * 90 + p[:, 1] * 70 + 9 * fr)
    setverts(b, v + n * ((1 - skin) * (.018 * (fr - .4) + .006 * fs) + skin * (.006 * (wr - .5) + .003 * (po - .5)) - .02 * mouth - .024 * eye)[:, None])
    c = mix(mix(col('5f7488'), col('c9d6df'), ss(.3, .72, fr * .7 + .3 * fbm(p * 5))), col('e9f0f3'), ss(.2, .9, n[:, 2]) * .5); c = mix(c, col('6f7f92'), ss(.75, .3, p[:, 2]) * .4); sk = mix(col('27323f'), col('6d8196'), ss(.25, .75, wr * .5 + po * .3 + .2 * fbm(p * 7))); c = mix(c, sk, skin); c = mix(c, col('10131a'), np.clip(eye + mouth * 1.1, 0, 1)); paint(b, c); parts = []
    ok = (skin < .12) & (p[:, 2] > .13) & (n[:, 2] > -.75); parts.append(locks(b, ok & (p[:, 2] > .3), 560 if not kid else 340, .21 if not kid else .16, .023, '7f95a8', 'e9f0f4', 3, .046 if not kid else .056, 1.25, .28)); parts.append(locks(b, ok & ((p[:, 2] < .42) | (x > j('lowerarm')[0])), 150 if not kid else 90, .15, .021, '768c9f', 'dde7ed', 5, .042, 1.2, .28))
    parts.append(locks(b, (skin < .2) & (q[:, 2] > -.14) & (q[:, 2] < .16) & (np.linalg.norm(q[:, :2], axis=1) < .19) & ~((q[:, 1] < -.03) & (np.abs(q[:, 0]) < .085) & (q[:, 2] < .2)), 95, .17, .02, '8ba0b2', 'f2f7f9', 9, .031, 1.0, .4))
    for s in (1, -1):
        e = ball(off(hd, s * .047, -.128 * (1 if not kid else 1.02), .052), .0155, seg=12); apply(e); w = verts(e) - off(hd, s * .047, -.128, .052); r = np.hypot(w[:, 0], w[:, 2]); paint(e, mix(col('0a1016'), col('9fe2f2'), ss(.003, .006, r)), col('46b8d8')[None] * (ss(.004, .007, r) * .8)[:, None]); parts.append(tag(e, 'Head'))
        t = limb([off(hd, s * .046, -.155, -.05), off(hd, s * .054, -.176, -.02), off(hd, s * .052, -.172, .012 if not kid else -.012)], [.0125, .0105, .002], 9, 3); parts.append(tag(paint(t, col('d9d2ba')), 'Head'))
        H = [off(hd, s * .1 * k_, .02, .12), off(hd, s * .19, .03, .15), off(hd, s * .27, -.01, .23), off(hd, s * .275, -.07, .32)] if not kid else [off(hd, s * .1, .01, .16), off(hd, s * .15, .0, .2), off(hd, s * .165, -.02, .25)]; t = limb(H, [.047, .04, .026, .003] if not kid else [.03, .02, .003], 14, 6); w = verts(t); f = fbm(w * 30); u = np.linalg.norm(w - H[0], axis=1); rg = np.sin(u * 170); setverts(t, w + norms(t) * (.0035 * rg)[:, None]); paint(t, mix(mix(col('2b3038'), col('6f7780'), f), col('cfe3ea'), ss(.12, .3, u)) * (.86 + .14 * rg)[:, None]); parts.append(tag(t, 'Head'))
        for fi in FING + ('thumb',): c_, b_ = j(fi + '_03', s), j(fi + '_02', s); d = c_ - b_; d /= np.linalg.norm(d); parts.append(spike(c_ + d * .02, d + A([0, 0, -.25]), .06, .0135, fi + '_03_' + ('l' if s > 0 else 'r'), '20262c', '6d7d88'))
        for q_ in range(3): parts.append(spike(off(j('foot', s), s * (q_ - 1) * .05, -.22, -.055), (0, -1, -.2), .045, .013, 'ball_' + ('l' if s > 0 else 'r') if 'ball_l' in J else 'foot_' + ('l' if s > 0 else 'r'), '20262c', '6d7d88'))
    if not kid:                                                            # icicles in the beard, a broken spear nobody came back for
        for i in range(7): a = (i - 3) * .3; parts.append(spike(off(hd, .1 * math.sin(a), -.1 - .055 * math.cos(a), -.09), (0, -.12, -1), .09 + .04 * (i % 2), .011, 'Head', '9fc6da', 'eefaff'))
        parts.append(tag(paint(limb([(-.17, .16, 1.4), (-.25, .34, 1.62), (-.3, .45, 1.76)], [.014, .013, .011], 8, 4), col('6b5038')), 'spine_03')); parts.append(leather(ringband((-.21, .25, 1.51), (-.35, .8, 1), .015, .07, .005, 12), 'spine_03', '7b2f1c'))
    return b, parts, 'Yeti', (1.0, .92), .92
def make_yetiling(): return make_yeti(True)

def chunk(c, r, bone, seed, rot=(0, 0, 0), snow=1., pal=('2f3a47', '66788a', 'a9bccb'), cuts=13, glow=None, seg=68):      # one split boulder: flat broken faces, bright worn edges, snow where it can lie
    r = A((r, r, r) if np.isscalar(r) else r, float); o = ball((0, 0, 0), 1, seg=seg); apply(o); d = verts(o); d /= np.linalg.norm(d, axis=1)[:, None]; rn = np.random.default_rng(seed); N = rn.normal(size=(cuts, 3)); N /= np.linalg.norm(N, axis=1)[:, None]; D = rn.uniform(.6, .95, cuts); t = D / np.maximum(d @ N.T, .02); s_ = np.sort(t, 1); m = np.minimum(s_[:, 0], 1.12); edge = ss(.12, .01, s_[:, 1] - s_[:, 0]); m = m * (1 - .03 * edge)
    q = d * m[:, None] * r; M = np.array(Euler(rot).to_matrix()); q = q @ M.T; f = fbm(q * 13 + seed, 4); f2 = fbm(q * 42 + seed, 3); nr = d @ M.T; q = q + nr * ((f - .5) * .05 * r.mean() + (f2 - .5) * .016 * r.mean())[:, None]; setverts(o, q + A(c)); n = norms(o)
    k = mix(col(pal[0]), col(pal[1]), ss(.22, .74, f * .65 + f2 * .35)); k = mix(k, col(pal[2]), edge * ss(.3, .6, f2) * .75); k *= (.72 + .34 * ss(-.7, .5, n[:, 2]))[:, None]; sn = ss(.45, .72, n[:, 2] + (fbm(q * 9 + 2) - .5) * .7) * snow; k = mix(k, col('eaf3f8'), sn * .92); g_ = None
    if glow: cr = ss(.02, .0, np.abs(fbm(q * 7 + seed * 3, 3) - .5)) * (1 - sn); k = mix(k, col(glow), cr * .8); g_ = col(glow)[None] * (cr * .9)[:, None]
    paint(o, k, g_); return tag(o, bone)
def crystal(p, d, h, r, bone, seed=0, c1='3f86ac', c2='dff6ff', glow=.18):
    d = A(d, float); d /= np.linalg.norm(d); a = np.cross(d, [.31, .87, .2]); a /= np.linalg.norm(a); b_ = np.cross(d, a); V, F = [], []; rn = np.random.default_rng(abs(int(seed))); k6 = rn.uniform(.8, 1.15, 6); lean = (a * rn.normal() + b_ * rn.normal()) * .08 * h
    for z, w in ((-.12, .8), (.0, 1.), (.72, .84), (1., 0.)):
        for i in range(6): an = i * 1.0472 + seed; V.append(A(p) + d * h * (z - (.07 * (i % 3) if z == .72 else 0)) + (a * math.cos(an) + b_ * math.sin(an)) * r * w * k6[i] + lean * max(0, z))
    for q in range(3): F += [(q * 6 + i, q * 6 + (i + 1) % 6, q * 6 + 6 + (i + 1) % 6, q * 6 + 6 + i) for i in range(6)]
    o = mesh_obj('ice', V, F); mod(o, 'REMESH', mode='SHARP', octree_depth=5, scale=.95) if False else None; mod(o, 'BEVEL', width=min(.006, r * .12), segments=1); o['keep'] = 1; w = verts(o); t = ((w - A(p)) @ d) / h; f = fbm(w * 22 + seed); c = mix(col(c1), col(c2), ss(-.1, 1, t * .8 + (f - .4) * .5)); paint(o, c, col('58c8f0')[None] * (glow * ss(.7, 0, t))[:, None]); return tag(o, bone)
def make_golem(lv=1):
    k = (.86, 1.0, 1.12)[lv]; hd = off(j('Head'), 0, -.06, .03 - .03 * lv); parts = []; S_ = 40 + lv * 100
    # the heart of it: a thin dark body seen between the stones, lit from inside
    sh = [ball((0, .02, .9), (.16, .13, .12)), ball((0, .02, 1.05), (.17, .14, .14)), ball((0, .02, 1.22), (.24, .15, .14)), limb([(0, .02, 1.3), off(hd, 0, .03, .04)], [.1, .08], 12, 4)]
    for s in (1, -1):
        u, l, h, t, c_, f = (j(q, s) for q in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot')); sh += [limb([(s * .12, .02, 1.26), u, l, h, off(h, s * .07)], [.09, .085, .07, .07, .05], 14, 5), limb([off(t, 0, 0, .06), c_, off(f, 0, 0, -.02)], [.09, .075, .07], 14, 5)]
    b = fuse(sh, .008, 3); v, n = verts(b), norms(b); f = fbm(v * 9); f2 = fbm(v * 30); setverts(b, v + n * (.02 * (f - .5) + .01 * (f2 - .5))[:, None]); cr = ss(.035, .0, np.abs(f - .5)); paint(b, mix(mix(col('18222c'), col('34465a'), f2), col('8fe6ff'), cr), col('3fb6e6')[None] * (.25 + .75 * cr)[:, None] * .8)
    P = dict(pal=(('34424f', '6f8496', 'b9ccd9'), ('2c3743', '5f7283', 'a7bccb'), ('232c37', '53667a', 'a4bccd'))[lv]); gl = '7fdcff'; C = lambda *a, **q: parts.append(chunk(*a, **{**P, **q}))
    C((0, .03, .87), (.21 * k, .18 * k, .13 * k), 'pelvis', S_ + 1); C((0, .0, 1.02), (.2 * k, .19 * k, .12 * k), 'spine_01', S_ + 2, (0, 0, .4), 0.); C((0, .06, 1.27), (.34 * k, .22 * k, .2 * k), 'spine_03', S_ + 3, (.1, 0, 0), glow=gl); C((0, -.1, 1.2), (.24 * k, .13 * k, .16 * k), 'spine_03', S_ + 4, (.15, 0, .2), .3, glow=gl)
    for s in (1, -1):
        d = 'l' if s > 0 else 'r'; u, l, h, t, c_, f = (j(q, s) for q in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot')); q = 5 if s > 0 else 25
        C(off(u, s * .0, .01, .06), (.17 * k, .17 * k, .15 * k), 'clavicle_' + d, S_ + q, (0, s * .3, .3)); C(lerp(u, l, .55), (.15 * k, .1 * k, .105 * k), 'upperarm_' + d, S_ + q + 1, (.3, 0, 0), .7); C(lerp(l, h, .42), (.185 * k, .125 * k, .13 * k), 'lowerarm_' + d, S_ + q + 2, (.5, 0, 0), .8, glow=gl); C(off(h, s * .09, 0, .0), (.12 * k, .115 * k, .1 * k), 'hand_' + d, S_ + q + 3, (0, .2, 0), .5)
        for z in range(3): C(off(h, s * .2, (z - 1) * .078 * k, -.02), (.06 * k, .044 * k, .05 * k), 'middle_01_' + d, S_ + q + 5 + z, (0, 0, .2 * z), .3, seg=30, cuts=9)
        C(off(h, s * .1, -.13 * k, -.03), (.045 * k, .055 * k, .045 * k), 'thumb_01_' + d, S_ + q + 9, snow=.2, seg=30, cuts=9)
        C(lerp(t, c_, .42), (.115 * k, .125 * k, .16 * k), 'thigh_' + d, S_ + q + 10, (0, 0, .5), .4); C(lerp(c_, f, .42), (.12 * k, .13 * k, .17 * k), 'calf_' + d, S_ + q + 11, (0, 0, .2), .5); C(off(f, 0, -.06, -.03), (.12 * k, .175 * k, .075 * k), 'foot_' + d, S_ + q + 12, (0, 0, 0), .8)
    # the head: a slab brow over two lights, a heavy jaw
    e = .92 + .1 * lv; C(off(hd, 0, .02, .09), (.125 * e, .13 * e, .115 * e), 'Head', S_ + 50); C(off(hd, 0, -.075 * e, .105), (.13 * e, .07, .042), 'Head', S_ + 51, (.25, 0, 0)); C(off(hd, 0, -.07 * e, -.035), (.105 * e, .085 * e, .055), 'Head', S_ + 52, (-.1, 0, 0), .1)
    for s in (1, -1): o = ball(off(hd, s * .05 * e, -.118 * e, .052), (.021, .014, .013), (0, s * .3, 0), 12); paint(o, col('e8fbff'), col('8fe8ff')); parts.append(tag(o, 'Head'))
    if lv:                                                                  # ice has grown on the old ones
        rn = np.random.default_rng(S_)
        for s in (1, -1):
            u = j('upperarm', s); d = 'clavicle_' + ('l' if s > 0 else 'r')
            for z in range(4 + 3 * lv): a = rn.uniform(-1, 1), rn.uniform(-1, 1); parts.append(crystal(off(u, s * .04 * a[0], .1 * a[1], .15 * k), (s * (.45 + .4 * a[0]), .5 * a[1] + .15, 1), rn.uniform(.12, .22) * (1 + .75 * (lv > 1)), rn.uniform(.024, .042) * k, d, z + 7 * s))
            for z in range(3 * lv): parts.append(crystal(off(lerp(j('lowerarm', s), j('hand', s), .15 + .2 * z), 0, .06, .08), (-s * .3, .5, 1), .1 + .05 * lv, .024 * k, 'lowerarm_' + ('l' if s > 0 else 'r'), z + 40))
        for z in range(5 + 3 * lv): parts.append(crystal((rn.uniform(-.2, .2), .2 * k, 1.16 + .028 * z), (rn.uniform(-.5, .5), 1, .7), rn.uniform(.14, .28) * (1 + .5 * (lv > 1)), rn.uniform(.026, .044) * k, 'spine_03', z + 60))
    if lv > 1:                                                              # Frostmaw: a crown of ice, tusks and a beard of icicles round an open maw
        for i in range(9): a = (i - 4) * .36; parts.append(crystal(off(hd, .115 * math.sin(a), .05 - .06 * math.cos(a), .185), (math.sin(a) * .7, .35, 1), .3 - .035 * abs(i - 4), .034, 'Head', i + 80))
        for i in range(11): a = (i - 5) * .24; parts.append(crystal(off(hd, .125 * math.sin(a), -.05 - .1 * math.cos(a), -.075), (.1 * math.sin(a), -.22, -1), .2 - .02 * abs(i - 5) + .03 * (i % 2), .021, 'Head', i + 120, '6fa6c4', 'f0fbff', .1))
        for s in (1, -1): parts.append(tag(paint(limb([off(hd, s * .085, -.13, -.03), off(hd, s * .15, -.2, .0), off(hd, s * .165, -.24, .1)], [.03, .024, .003], 10, 5), col('d8ecf4'), col('58c8f0') * .12), 'Head'))
        o = ball(off(hd, 0, -.135, .005), (.07, .02, .02), seg=16); parts.append(tag(paint(o, col('9fecff'), col('4fc4ee')), 'Head'))
    return b, parts, ('Icebound goleling', 'Elder golem', 'Frostmaw')[lv], (.95, 1.0), .66
def make_goleling(): return make_golem(0)
def make_frostmaw(): return make_golem(2)

# ------------------------------------------------------------------ the Astral Breach
def plate(shapes, bone, vox=.0062, c=('1d2230', '3e4a66', '9fb4d6'), line='4fd8ff', k=1., seed=0):      # alien armour: smooth cast shell, worn edges, a lit channel cut into it
    o = fuse(shapes, vox, 3); v, n = verts(o), norms(o); m = v.mean(0); q = v - m; f = fbm(v * 16 + seed); f2 = fbm(v * 46 + seed); R_ = np.abs(q).max(0) + 1e-6; u = np.arctan2(q[:, 0] / R_[0], q[:, 2] / R_[2]); L = ss(.045, .02, np.abs(np.abs(q[:, 0] / R_[0]) - .45 - .12 * np.sin(q[:, 2] / R_[2] * 3))) * ss(-.9, -.6, q[:, 2] / R_[2]) * ss(.92, .7, np.abs(q[:, 2] / R_[2])) * k; setverts(o, v + n * (-.009 * L + .002 * (f2 - .5))[:, None])
    s_ = mix(col(c[0]), col(c[1]), ss(.25, .8, f * .7 + f2 * .3)); s_ = mix(s_, col(c[2]), ss(.6, .78, f2) * .35 + .2 * ss(.4, .9, n[:, 2])); paint(o, mix(s_, col(line), L), col(line)[None] * (L * .9)[:, None]); return tag(o, bone)
def make_cyclops():
    hd = off(j('Head'), 0, -.05, .03); g = 1.12; sh = brute(g, .98); sh += [ball(off(hd, 0, .02, .07), (.125, .135, .13)), ball(off(hd, 0, -.05, -.02), (.11, .1, .08)), ball((0, .14, 1.3), (.27, .15, .17))]
    b = fuse(sh, .0075, 4); v, n = verts(b), norms(b); p = v.copy(); m = fbm(p * 5 + 2); wr = fbm(p * A([18, 18, 40]), 3); d, i_ = cells(p * 26); sc_ = ss(.55, .25, d); vein = ss(.022, .0, np.abs(fbm(p * 6 + 11, 3) - .5)) * ss(.45, .6, fbm(p * 3 + 5))
    setverts(b, v + n * (.007 * (wr - .5) + .005 * sc_ + .004 * vein)[:, None]); c = mix(col('1f1c33'), col('5a5480'), ss(.2, .75, m * .5 + wr * .5)); c = mix(c, col('8d86b4'), sc_ * ss(.5, .75, m) * .45); c = mix(c, col('a9a2c4'), (n[:, 1] < -.4) * np.exp(-(p[:, 0] / .16) ** 2) * ss(.85, .95, p[:, 2]) * ss(1.2, 1.1, p[:, 2]) * .35); c = mix(c, col('62d6ff'), vein * .75); paint(b, c, col('3fbcf4')[None] * (vein * .7)[:, None]); parts = []
    # one eye, in a socket of armour
    E = off(hd, 0, -.115, .07); e = ball(E, .066, seg=30); apply(e); w = (verts(e) - E) / .066; r = np.hypot(w[:, 0], w[:, 2]) * (w[:, 1] < 0) + 2. * (w[:, 1] >= 0); an = np.arctan2(w[:, 0], w[:, 2]); ir = .5 + .5 * np.sin(an * 26 + 4 * fbm(w * 5)); k = mix(col('d7c9e6'), mix(col('1b66c8'), col('8ff4ff'), ir * ss(.62, .25, r)), ss(.66, .6, r)); k = mix(k, col('04060c'), ss(.24, .2, r)); k = mix(k, col('7a3f8a'), ss(.03, .0, np.abs(fbm(w * 4) - .5)) * ss(.6, .75, r) * .7); paint(e, k, col('3fb4ff')[None] * (ss(.66, .5, r) * ss(.2, .3, r) * (.5 + .5 * ir))[:, None]); parts.append(tag(e, 'Head'))
    parts.append(plate([ball(off(hd, 0, -.02, .165), (.13, .15, .05), (.18, 0, 0)), ball(off(hd, 0, -.125, .148), (.11, .06, .03), (.45, 0, 0)), limb([off(hd, 0, -.1, .17), off(hd, 0, .03, .235), off(hd, 0, .19, .25)], [.034, .04, .008], 12, 5)], 'Head', seed=3))
    for s in (1, -1):
        dd = 'l' if s > 0 else 'r'; parts.append(plate([ball(off(hd, s * .1, -.045, .05), (.042, .095, .085)), ball(off(hd, s * .075, -.11, -.01), (.05, .05, .036)), limb([off(hd, s * .12, .0, .09), off(hd, s * .2, .06, .16), off(hd, s * .22, .13, .29)], [.034, .024, .003], 10, 5)], 'Head', k=0, seed=5))
        t = limb([off(hd, s * .055, -.15, -.06), off(hd, s * .085, -.215, -.09), off(hd, s * .045, -.255, -.13)], [.021, .017, .003], 10, 5); parts.append(tag(paint(t, mix(col('2a2438'), col('b9b0cc'), ss(-.1, -.25, verts(t)[:, 1] - hd[1]))), 'Head'))     # mandibles
        u, l, h, t_, k_, f = (j(q, s) for q in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot'))
        parts.append(plate([ball(off(u, s * .01, .0, .1), (.19, .19, .1), (0, s * .35, 0)), ball(off(u, s * .12, 0, .03), (.11, .16, .075), (0, s * .8, 0)), limb([off(u, -s * .02, .04, .17), off(u, s * .03, .09, .29), off(u, s * .12, .15, .42)], [.055, .04, .004], 12, 5)], 'clavicle_' + dd, seed=7 + s))
        parts.append(plate([limb([lerp(l, h, .12), lerp(l, h, .5), lerp(l, h, .9)], [.112, .135, .1], 20, 6), ball(off(lerp(l, h, .5), 0, .03, .08), (.15, .07, .07))], 'lowerarm_' + dd, seed=11 + s))
        for z in range(3): parts.append(crystal(off(lerp(l, h, .25 + .22 * z), 0, .05, .13), (-s * .2, .35, 1), .15 - .02 * z, .026, 'lowerarm_' + dd, z, '3a2f8a', '9fe6ff', .5))
        for z in range(4): m_ = j(('index', 'middle', 'ring')[min(z, 2)] + '_01', s); parts.append(plate([ball(off(m_, s * .0, (.03 if z == 3 else 0), .035), (.036, .026, .026))], 'hand_' + dd, .0045, k=0, seed=z))
        parts.append(plate([ball(off(lerp(t_, k_, .4), s * .03, -.05, 0), (.115, .11, .17))], 'thigh_' + dd, k=.8, seed=17)); parts.append(plate([limb([off(k_, 0, -.02, .05), lerp(k_, f, .4), lerp(k_, f, .85)], [.1, .118, .088], 18, 5), ball(off(k_, 0, -.09, .03), (.06, .045, .075))], 'calf_' + dd, seed=19)); parts.append(plate([ball(off(f, 0, -.075, -.015), (.092, .15, .05))], 'foot_' + dd, k=0, seed=21))
    # breastplate round a captive star
    o = plate([ball((0, -.115, 1.22), (.27, .125, .15)), ball((0, -.06, 1.06), (.2, .15, .09))], 'spine_03', seed=2); q = verts(o) - A([0, -.24, 1.2]); hole = ss(.085, .06, np.hypot(q[:, 0], q[:, 2])) * (q[:, 1] < .1); setverts(o, verts(o) + hole[:, None] * A([0, .07, 0])); parts.append(o)
    e = ball((0, -.2, 1.2), .052, seg=20); apply(e); w = verts(e); f = fbm(w * 40); paint(e, mix(col('5fd8ff'), col('ffffff'), f), mix(col('2f9ff0'), col('dffaff'), f)); parts.append(tag(e, 'spine_03')); parts.append(iron(ringband((0, -.225, 1.2), (0, 1, 0), .074, .03, .014, 30), 'spine_03', '7d8cab', .05))
    for i in range(8): a = i * .785; parts.append(spike((.1 * math.sin(a), -.235, 1.2 + .1 * math.cos(a)), (math.sin(a), -.5, math.cos(a)), .05, .014, 'spine_03', '4a5674', 'b8c8e6'))
    parts.append(plate([ball((0, .02, .9), (.235, .2, .055))], 'pelvis', k=0, seed=23)); parts.append(rags(0, .01, .89, .5, (.215, .19), (.16, .21), -.5, .5, 16, 9, 4, '15162a', '3c3f6a')); parts.append(rags(0, .02, .89, .48, (.22, .2), (.19, .22), 2.5, 3.78, 18, 9, 9, '15162a', '3c3f6a'))
    for i in range(6): parts.append(crystal((0 + .05 * (-1) ** i, .2, 1.12 + .045 * i), (.3 * (-1) ** i, 1, .8), .2 + .05 * (i % 3), .034, 'spine_03', i + 9, '3a2f8a', '9fe6ff', .5))
    return b, parts, 'Astral cyclops', (.95, 1.5), .5
def make_stalker():
    hd = off(j('Head'), 0, -.05, .03); sh = [ball((0, .03, .86), (.13, .11, .1)), ball((0, .015, 1.0), (.1, .085, .14)), ball((0, .02, 1.18), (.17, .13, .15)), ball((0, .06, 1.27), (.2, .12, .1)), limb([(0, .05, 1.3), (0, -.01, 1.39), off(hd, 0, .02, .03)], [.085, .06, .06], 14, 4)]
    sh += [limb([off(hd, 0, -.13, .0), off(hd, 0, -.06, .06), off(hd, 0, .07, .11), off(hd, 0, .22, .1), off(hd, 0, .33, .04)], [.045, .078, .088, .07, .02], 20, 6), ball(off(hd, 0, -.09, -.02), (.05, .075, .035))]
    for s in (1, -1):
        u, l, h, t, k, f = (j(q, s) for q in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot')); sh += [limb([off(u, -s * .05), u, lerp(u, l, .45), l], [.08, .078, .055, .042], 14, 5), limb([l, lerp(l, h, .3), h], [.044, .052, .03], 14, 5), limb([off(t, 0, 0, .04), lerp(t, k, .4), k], [.095, .09, .055], 14, 5), limb([k, lerp(k, f, .28), lerp(k, f, .7), off(f, 0, 0, .02)], [.056, .062, .036, .036], 14, 5), ball(off(f, 0, -.03, -.02), (.036, .06, .034))]; hand(s, .036, .0135, sh)
        for q in range(3): sh.append(limb([off(f, 0, -.03, -.03), off(f, s * (q - 1) * .045, -.12, -.03), off(f, s * (q - 1) * .06, -.21, -.06)], [.026, .021, .006], 9, 4))
    b = fuse(sh, .0062, 4); v, n = verts(b), norms(b); p = v.copy(); q = p - hd; m = fbm(p * 6 + 1); fi = fbm(p * 50, 2); rb = np.sin(p[:, 2] * 150) * np.exp(-(p[:, 0] / .13) ** 4) * ss(.9, .96, p[:, 2]) * ss(1.27, 1.2, p[:, 2]); seg = np.sin(np.abs(p[:, 0]) * 120) * (np.abs(p[:, 0]) > .3) + np.sin(p[:, 2] * 110) * (p[:, 2] < .75); mth = np.exp(-((q[:, 2] + .012) / .008) ** 2) * (q[:, 1] < -.07) * ss(.06, .045, np.abs(q[:, 0])); eye = sum(np.exp(-(((q[:, 0] - s * .05) / .016) ** 2 + ((q[:, 2] - .045 + .25 * (q[:, 1] + .09)) / .009) ** 2)) * ss(-.13, -.11, q[:, 1]) * ss(-.01, -.04, q[:, 1]) for s in (1, -1)); sp = ss(.03, .0, np.abs(fbm(p * 7 + 30, 3) - .5)) * ss(.55, .7, fbm(p * 3 + 8)) * (n[:, 1] > -.3)
    setverts(b, v + n * (.005 * rb + .003 * seg + .003 * (fi - .5) - .012 * mth - .01 * eye)[:, None]); c = mix(col('0f1620'), col('3a4f5e'), ss(.25, .8, m * .6 + fi * .4)); c = mix(c, col('7f95a0'), ss(.0, .9, rb) * .4 + ss(.3, .9, seg) * .22); c = mix(c, col('1a0d1c'), mth); c = mix(c, col('c06cff'), sp * .8 + eye); paint(b, c, col('9a3cf0')[None] * np.clip(sp * .6 + eye * 1.2, 0, 1)[:, None]); parts = []
    for s in (1, -1):
        l, h = j('lowerarm', s), j('hand', s); d = 'l' if s > 0 else 'r'; e = off(l, -s * .13, .1, .02); o = limb([lerp(l, h, .85) + A([0, .02, .03]), lerp(l, h, .3) + A([0, .06, .05]), e, off(e, -s * .13, .1, -.06)], [.012, .03, .024, .002], 9, 6); w = verts(o); w[:, 2] = l[2] + (w[:, 2] - l[2]) * .55; setverts(o, w); paint(o, mix(col('1a222c'), col('a9c0c8'), ss(0, .28, np.abs(w[:, 0] - h[0])))); parts.append(tag(o, 'lowerarm_' + d))          # arm blades
        for fn in FING + ('thumb',): c_, b_ = j(fn + '_03', s), j(fn + '_02', s); q_ = c_ - b_; q_ /= np.linalg.norm(q_); parts.append(spike(c_ + q_ * .015, q_ + A([0, 0, -.3]), .095, .0095, fn + '_03_' + d, '151b22', '9fb4bc'))
        parts.append(spike(off(hd, s * .03, -.13, -.03), (0, -.3, -1), .05, .006, 'Head')); parts.append(spike(off(hd, s * .042, -.1, -.025), (0, -.3, -1), .036, .006, 'Head'))
    for i in range(9): z = 1.36 - i * .052; parts.append(spike((0, .14 - .012 * abs(i - 3), z), (0, 1, .55 - .05 * i), .16 - .014 * abs(i - 2), .02, 'spine_03' if i < 4 else 'spine_02' if i < 6 else 'spine_01', '19222b', '7f95a0'))
    for q_ in range(4): parts.append(tag(paint(limb([off(hd, 0, .26 - .02 * q_, .1), off(hd, .1 * (q_ - 1.5), .38, .06), off(hd, .13 * (q_ - 1.5), .5, -.08), off(hd, .12 * (q_ - 1.5), .52, -.22)], [.016, .013, .01, .003], 8, 5), col('2c3f4c'), col('9a3cf0') * .12), 'Head'))
    return b, parts, 'Xeno stalker', (.95, 1.6), .42

# ------------------------------------------------------------------ the Infernal Rift and the Chrono Citadel
def membrane(s, root, wrist, tips, hip, bone, c1, c2, vein, seed=0, glow=0):        # a folded, tattered wing: fingers fanned from the wrist
    P = lambda q: A([s * q[0], q[1], q[2]]); root, wrist, hip = P(root), P(wrist), P(hip); tips = [P(q) for q in tips]; out = []; rn = np.random.default_rng(seed)
    F_ = [[wrist, (wrist + t) / 2 + A([s * .06, .05, .05]), t] for t in tips] + [[wrist, (wrist + hip) / 2 + A([s * .02, .07, 0]), hip]]
    cv = lambda q, t: (1 - t) ** 2 * q[0] + 2 * t * (1 - t) * q[1] + t * t * q[2]
    for i in range(len(F_) - 1):
        V, F = [], []; N, M = 15, 11; hole = [(rn.uniform(.45, .9), rn.uniform(.25, .75), rn.uniform(.05, .11)) for _ in range(2)]
        for a in range(N):
            for b in range(M):
                t, w = a / (N - 1), b / (M - 1); bow = math.sin(w * math.pi); t2 = t * (1 - .34 * bow * t - .1 * t * rn.random()); V.append(cv(F_[i], t2) * (1 - w) + cv(F_[i + 1], t2) * w + A([0, .07 * bow * t, 0]))
        for a in range(N - 1):
            for b in range(M - 1):
                if any((a / N - h[0]) ** 2 * 2 + (b / M - h[1]) ** 2 < h[2] ** 2 for h in hole): continue
                k = a * M + b; F.append((k, k + 1, k + M + 1, k + M))
        o = mesh_obj('web', V, F); mod(o, 'SOLIDIFY', thickness=.007, offset=0); w = verts(o); f = fbm(w * 11 + seed); ve = ss(.016, 0, np.abs(fbm(w * 8 + 5 + seed) - .5)); paint(o, mix(mix(col(c1), col(c2), f), col(vein), ve * .7), col(vein)[None] * (ve * glow)[:, None]); o['keep'] = 1; out.append(tag(o, bone))
    for q in F_[:-1]: out.append(tag(plain(limb([cv(q, t) for t in (0, .33, .66, 1)], [.022, .017, .012, .002], 8, 3), c1, 'a08a78'), bone))
    out.append(tag(plain(limb([root, (root + wrist) / 2 + A([s * .05, .06, .0]), wrist], [.052, .038, .027], 12, 5), c1, c2), bone)); out.append(spike(wrist, (s * .2, -.3, 1), .16, .024, bone, '1a1412', 'b9a68c')); return out
def plain(o, a, b, k=26): w = verts(o); return paint(o, mix(col(a), col(b), ss(.3, .7, fbm(w * k))))
def horn(pts, r, c1, c2, bone='Head', rings=150):                                       # a ridged horn along a curve
    t = limb(pts, [r * k for k in np.linspace(1, .06, len(pts))], 16, 8); w = verts(t); u = segdist(w, pts[0], pts[0]); L = np.linalg.norm(A(pts[-1]) - A(pts[0])); rg = np.sin(u * rings); setverts(t, w + norms(t) * (r * .11 * rg * ss(L, L * .5, u))[:, None]); paint(t, mix(mix(col(c1) * .7, col(c1) * 1.3, fbm(w * 30)), col(c2), ss(L * .5, L, u)) * (.84 + .16 * rg)[:, None]); return tag(t, bone)
def demon_head(sh, hd, k=1.):                                                           # heavy brow, long jaw, cheekbones
    sh += [ball(off(hd, 0, .01, .07), (.112 * k, .13 * k, .115 * k)), ball(off(hd, 0, -.07, -.015), (.09 * k, .1 * k, .075 * k)), ball(off(hd, 0, -.115, -.058), (.07 * k, .068 * k, .042 * k)), ball(off(hd, 0, -.105, .073), (.1 * k, .045 * k, .028 * k), (.25, 0, 0)), ball(off(hd, 0, -.15, .02), (.034 * k, .035 * k, .036 * k)), limb([off(hd, 0, -.15, -.07), off(hd, 0, -.19, -.13)], [.026, .003], 8, 3)]
    for s in (1, -1): sh += [ball(off(hd, s * .075 * k, -.085, .012), (.036, .045, .03)), limb([off(hd, s * .1, .0, .04), off(hd, s * .16, .05, .075), off(hd, s * .22, .1, .12)], [.034, .024, .003], 10, 4)]
def demon_skin(b, hd, pal, lava, crack=1., glow=.9):                                   # burnt hide that splits open over what burns beneath
    v, n = verts(b), norms(b); p = v.copy(); q = p - hd; m = fbm(p * 5 + 2); wr = fbm(p * A([18, 18, 42]), 3); d, i_ = cells(p * 20); sc_ = ss(.55, .2, d); w1 = np.abs(fbm(p * 5.2 + 9, 3) - .5); zone = ss(.42, .62, fbm(p * 2.4 + 4)) + .8 * np.exp(-(p[:, 0] / .17) ** 2 - ((p[:, 2] - 1.12) / .17) ** 2) * (n[:, 1] < 0) + .7 * ss(.42, .52, np.abs(p[:, 0])); cr = ss(.015, .002, w1) * np.clip(zone, 0, 1) * crack
    eye = sum(np.exp(-(((q[:, 0] - s * .047) / .024) ** 2 + ((q[:, 2] - .036 - .3 * (np.abs(q[:, 0]) - .047)) / .013) ** 2)) for s in (1, -1)) * (q[:, 1] < -.05); mo = np.exp(-((q[:, 2] + .043 - 2.2 * q[:, 0] ** 2) / .0085) ** 2) * ss(.082, .066, np.abs(q[:, 0])) * (q[:, 1] < -.08); nos = sum(np.exp(-(((q[:, 0] - s * .013) / .008) ** 2 + ((q[:, 2] - .008) / .009) ** 2)) for s in (1, -1)) * (q[:, 1] < -.14)
    ab = np.exp(-(p[:, 0] / .13) ** 4) * ss(.86, .93, p[:, 2]) * ss(1.12, 1.06, p[:, 2]) * (n[:, 1] < -.2); gr = np.clip(np.exp(-(p[:, 0] / .01) ** 2) + sum(np.exp(-((p[:, 2] - z) / .009) ** 2) for z in (.93, .985, 1.04, 1.09)), 0, 1)
    setverts(b, v + n * (.008 * (wr - .5) + .008 * (sc_ - .4) - .016 * cr - .022 * eye - .016 * mo - .01 * nos - .011 * ab * gr)[:, None]); c = mix(col(pal[0]), col(pal[1]), ss(.2, .75, m * .5 + wr * .5)); c = mix(c, col(pal[2]), sc_ * ss(.4, .75, m) * .5 + .18 * ss(.3, .9, n[:, 2])); c = c * (1 - .45 * np.clip(ab * gr, 0, 1))[:, None]; h = np.clip(cr + mo * .7, 0, 1); c = mix(c, col(lava[0]), ss(.05, .5, h)); c = mix(c, col(lava[1]), ss(.55, .95, h)); c = mix(c, col('0a0506'), np.clip(eye + nos, 0, 1) * .9); paint(b, c, mix(col(lava[0]), col(lava[1]), h) * (h * glow)[:, None])
def demon_face(parts, hd, iris, L=.055, n=5):
    for s in (1, -1):
        e = ball(off(hd, s * .047, -.1, .036), .0175, seg=14); apply(e); w = verts(e); paint(e, mix(col('fff3d0'), col(iris), ss(.0, .014, np.abs(w[:, 0] - hd[0] - s * .047))), col(iris) * 1.); parts.append(tag(e, 'Head')); parts.append(spike(off(hd, s * .052, -.15, -.052), (s * .15, -.35, 1), L * 1.35, .012, 'Head', '9a8a6a', 'f0e6cc'))
        for k in range(n - 2): parts.append(spike(off(hd, s * (.012 + .016 * k), -.172 + .008 * k, -.032), (0, -.1, -1), L * .5, .006, 'Head', '9a8a6a', 'f0e6cc'))
def claws(parts, s, L, r, c1, c2):
    dd = 'l' if s > 0 else 'r'
    for fn in FING + ('thumb',): c_, b_ = j(fn + '_03', s), j(fn + '_02', s); q_ = c_ - b_; q_ /= np.linalg.norm(q_); parts.append(spike(c_ + q_ * .012, q_ + A([0, 0, -.35]), L, r, fn + '_03_' + dd, c1, c2))
def make_fiend():
    hd = off(j('Head'), 0, -.045, .035); g = 1.02; sh = brute(g, .92); demon_head(sh, hd); sh.append(ball((0, .12, 1.3), (.25, .13, .15))); b = fuse(sh, .0072, 4); demon_skin(b, hd, ('140c0c', '54291f', '9a5a40'), ('ff5a12', 'ffd070'), 1.1); parts = []; demon_face(parts, hd, 'ffb030')
    for s in (1, -1):
        dd = 'l' if s > 0 else 'r'; parts.append(horn([off(hd, s * .07, -.02, .15), off(hd, s * .19, .03, .2), off(hd, s * .3, .02, .17), off(hd, s * .355, -.08, .13), off(hd, s * .33, -.2, .17), off(hd, s * .29, -.26, .26)], .052, '1c1311', '7a5a40')); claws(parts, s, .1, .0145, '120b09', '6a4634'); u, l, h, t, k, f = (j(q, s) for q in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot'))
        for i in range(4): parts.append(spike(off(u, s * (-.05 + .05 * i), .04 + .02 * (i % 2), .115 - .012 * i), (s * (.1 + .22 * i), .35, 1), .15 - .02 * abs(i - 1), .026, 'clavicle_' + dd, '1a1110', '8a5a40'))
        for i in range(3): parts.append(spike(off(lerp(l, h, .15 + .25 * i), 0, .06, .05), (-s * .3, 1, .6), .1, .02, 'lowerarm_' + dd, '1a1110', '8a5a40'))
        for q in (.45, .72): parts.append(iron(ringband(lerp(l, h, q), h - l, .112 if q < .6 else .095, .034, .012), 'lowerarm_' + dd, '4a4442', .7))
        for q in range(3): parts.append(spike(off(f, s * (q - 1) * .052, -.225, -.052), (s * (q - 1) * .1, -1, -.12), .07, .02, 'foot_' + dd, '120b09', '6a4634'))
        parts += membrane(s, (.12, .17, 1.3), (.34, .36, 1.72), [(.82, .46, 1.5), (.78, .54, 1.02), (.5, .52, .68)], (.1, .2, 1.0), 'spine_03', '231210', '6a2a1c', 'ff6a20', 3 + s, .35)
    for i in range(8): z = 1.42 - i * .062; parts.append(spike((0, .2 - .01 * abs(i - 3), z), (0, 1, .6), .13 - .012 * abs(i - 2), .024, 'spine_03' if i < 4 else 'spine_02' if i < 6 else 'spine_01', '1a1110', '8a5a40'))
    tl = limb([(0, .17, .88), (0, .32, .78), (.04, .46, .6), (.1, .6, .5), (.12, .74, .52)], [.075, .055, .04, .026, .014], 14, 7); w = verts(tl); cr = ss(.03, .004, np.abs(fbm(w * 6 + 9, 3) - .5)); paint(tl, mix(mix(col('140c0c'), col('54291f'), fbm(w * 9)), col('ff7a20'), cr), col('ff6a18')[None] * cr[:, None]); parts.append(tag(tl, 'pelvis')); parts.append(spike((.12, .73, .52), (.2, 1, .25), .15, .034, 'pelvis', '1a1110', '8a5a40'))
    parts.append(leather(ringband((0, .015, .9), (0, .04, 1), (.222, .19), .07, .016), 'pelvis', '2f1c14')); parts.append(iron(ball((0, -.205, .9), (.055, .02, .05)), 'pelvis', '5a524c', .7)); parts.append(rags(0, .01, .89, .5, (.21, .18), (.15, .2), -.55, .55, 18, 9, 4, '1c0f0d', '4a2219')); parts.append(rags(0, .02, .89, .5, (.215, .19), (.18, .2), 2.5, 3.78, 18, 9, 9, '1c0f0d', '4a2219'))
    for s in (1, -1):
        for i in range(7): c = off((s * (.23 - .035 * i), -.16 - .012 * i - .03 * math.sin(i * .5), 1.33 - .045 * i), 0); parts.append(iron(ringband(c, (s * .8, .2, -.9 if i % 2 else .7), (.026, .018), .012, .01, 9), 'spine_03', '4a4442', .7))
    return b, parts, 'Pit fiend', (.95, 1.18), .66
def make_azhazel():
    hd = off(j('Head'), 0, -.05, .04); g = 1.13; sh = brute(g, .9); demon_head(sh, hd, 1.06); sh.append(ball((0, .13, 1.31), (.28, .14, .17))); b = fuse(sh, .0068, 4); demon_skin(b, hd, ('0b1120', '233a5c', '6f8cb0'), ('1c8cff', 'c8f6ff'), 1.1, .95); parts = []; demon_face(parts, hd, '7fe8ff', .06, 6)
    PC, PL = ('14161d', '363c4a', 'a08a5e'), '3fb0ff'
    for s in (1, -1):
        dd = 'l' if s > 0 else 'r'; u, l, h, t, k, f = (j(q, s) for q in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot'))
        parts.append(horn([off(hd, s * .075, -.03, .15), off(hd, s * .17, -.02, .24), off(hd, s * .25, .05, .36), off(hd, s * .24, .13, .5), off(hd, s * .16, .15, .63)], .058, '131722', '7f9cc0')); parts.append(horn([off(hd, s * .09, .03, .1), off(hd, s * .2, .07, .1), off(hd, s * .27, .02, .04), off(hd, s * .26, -.08, .0)], .036, '131722', '7f9cc0')); claws(parts, s, .085, .014, '0c1018', '5a7a9c')
        parts.append(plate([ball(off(u, s * .0, .0, .1), (.2, .2, .11), (0, s * .3, 0)), limb([off(u, -s * .04, -.12, .15), off(u, -s * .02, 0, .22), off(u, -s * .04, .14, .15)], [.03, .045, .03], 12, 4)], 'clavicle_' + dd, .0062, PC, PL, .9, 3 + s)); parts.append(plate([ball(off(u, s * .11, 0, .035), (.12, .18, .085), (0, s * .75, 0))], 'clavicle_' + dd, .0062, PC, PL, 0, 9 + s)); parts.append(iron(limb([off(u, s * .19, -.15, .06), off(u, s * .215, 0, .075), off(u, s * .19, .15, .06)], [.012] * 3, 8, 4), 'clavicle_' + dd, '9a7a44', .15))
        for i, (x, y, L) in enumerate(((-.03, 0, .3), (.05, .06, .24), (.05, -.07, .22), (.14, 0, .18))): parts.append(horn([off(u, s * x, y, .17 - .3 * max(0, x - .05)), off(u, s * (x + .06), y * 1.3, .17 + L * .55), off(u, s * (x + .05 - .02 * i), y * 1.5 + .05, .17 + L)], .03, '10131c', '6f8cb0', 'clavicle_' + dd, 170))
        parts.append(plate([limb([lerp(l, h, .1), lerp(l, h, .45), lerp(l, h, .92)], [.108, .132, .096], 20, 6), ball(off(lerp(l, h, .25), 0, .09, .03), (.09, .06, .06))], 'lowerarm_' + dd, .006, PC, PL, .9, 11 + s)); 
        for i in range(3): parts.append(spike(off(lerp(l, h, .15 + .22 * i), 0, .1, .06), (-s * .35, 1, .5), .16 - .03 * i, .024, 'lowerarm_' + dd, '10131c', '6f8cb0'))
        for q in (.08, .94): parts.append(iron(ringband(lerp(l, h, q), h - l, .112 if q < .5 else .092, .024, .014), 'lowerarm_' + dd, '9a7a44', .15))
        parts.append(plate([ball(off(lerp(t, k, .42), s * .035, -.055, 0), (.12, .115, .18))], 'thigh_' + dd, .0065, PC, PL, .8, 17)); parts.append(plate([limb([off(k, 0, -.02, .05), lerp(k, f, .4), lerp(k, f, .88)], [.1, .12, .09], 18, 5), ball(off(k, 0, -.1, .04), (.06, .05, .09))], 'calf_' + dd, .0062, PC, PL, .9, 19)); parts.append(spike(off(k, 0, -.13, .07), (0, -.6, 1), .12, .024, 'calf_' + dd, '10131c', '6f8cb0')); parts.append(plate([ball(off(f, 0, -.075, -.012), (.094, .15, .052))], 'foot_' + dd, .006, PC, PL, 0, 21))
        for q in range(3): parts.append(spike(off(f, s * (q - 1) * .052, -.215, -.045), (s * (q - 1) * .1, -1, -.1), .07, .02, 'foot_' + dd, '10131c', '6f8cb0'))
        parts += membrane(s, (.14, .18, 1.32), (.42, .4, 1.98), [(1.12, .5, 1.72), (1.08, .62, 1.12), (.8, .64, .66), (.42, .58, .5)], (.1, .22, 1.0), 'spine_03', '0e1526', '274a7a', '4fc0ff', 13 + s, .4)
        parts.append(rags(s * .02, .01, .89, .5, (.235, .2), (.29, .23), s * .75 if s > 0 else -2.3, 2.3 if s > 0 else -.75, 22, 9, 35 + s, '10121c', '2f3650'))
    o = plate([ball((0, -.105, 1.24), (.29, .13, .13)), ball((0, .1, 1.22), (.27, .12, .17))], 'spine_03', .0065, PC, PL, .6, 2); parts.append(o); parts.append(plate([ball((0, -.14, 1.06), (.14, .09, .05)), ball((0, -.13, .985), (.125, .09, .045))], 'spine_02', .0055, PC, PL, 0, 4)); parts.append(iron(limb([(-.26, -.17, 1.33), (-.12, -.225, 1.2), (0, -.235, 1.13), (.12, -.225, 1.2), (.26, -.17, 1.33)], [.012, .016, .02, .016, .012], 10, 5), 'spine_03', '9a7a44', .15))
    e = ball((0, -.225, 1.25), (.045, .03, .058), seg=18); apply(e); w = verts(e); f = fbm(w * 30); paint(e, mix(col('2f9ff0'), col('e8fbff'), f), mix(col('2f9ff0'), col('dffaff'), f)); parts.append(tag(e, 'spine_03')); parts.append(iron(ringband((0, -.222, 1.25), (0, 1, 0), (.05, .062), .028, .013, 24), 'spine_03', '9a7a44', .15))
    parts.append(plate([ball((0, .015, .9), (.238, .205, .05))], 'pelvis', .0062, PC, PL, 0, 23)); parts.append(iron(ball((0, -.215, .895), (.06, .024, .06)), 'pelvis', '9a7a44', .15)); parts.append(rags(0, .01, .88, .34, (.215, .19), (.16, .23), -.5, .5, 20, 14, 4, '10121c', '2f3650')); parts.append(rags(0, .02, .88, .3, (.22, .2), (.21, .26), 2.45, 3.83, 22, 14, 9, '10121c', '2f3650'))
    for i in range(7): z = 1.46 - i * .07; parts.append(spike((0, .24 - .012 * abs(i - 3), z), (0, 1, .7), .16 - .014 * abs(i - 2), .027, 'spine_03' if i < 4 else 'spine_02' if i < 6 else 'spine_01', '10131c', '6f8cb0'))
    # the headsman's greatsword: a broken-backed slab with blue fire in its fuller
    c = lerp(j('hand', -1), j('middle_01', -1), .75) + A([0, 0, -.045]); hn = limb([off(c, 0, .42), off(c, 0, .1), off(c, 0, -.16)], [.021, .023, .022], 12, 5); w = verts(hn); paint(hn, mix(col('17110f'), col('4a382c'), .5 + .5 * np.sin(w[:, 1] * 130 + 9 * w[:, 2]))); parts.append(tag(hn, 'hand_r')); parts.append(iron(ball(off(c, 0, .44), (.036, .042, .036)), 'hand_r', '9a7a44', .2)); parts.append(iron(limb([off(c, 0, -.14, -.19), off(c, 0, -.185, -.08), off(c, 0, -.17), off(c, 0, -.185, .08), off(c, 0, -.14, .19)], [.006, .026, .036, .026, .006], 12, 5), 'hand_r', '9a7a44', .2))
    bl = [(-.17, -.055), (-.17, .055), (-.3, .1), (-.9, .125), (-1.32, .15), (-1.5, .0), (-1.38, -.085), (-1.12, -.1), (-1.09, -.06), (-1.02, -.105), (-.72, -.1), (-.69, -.055), (-.62, -.1), (-.3, -.085)]; m_ = len(bl); V = [(c[0] + d, c[1] + y, c[2] + z) for d in (-.013, .013) for y, z in bl]; F = [tuple(range(m_)), tuple(range(2 * m_ - 1, m_ - 1, -1))] + [(i, i + m_, (i + 1) % m_ + m_, (i + 1) % m_) for i in range(m_)]; o = mesh_obj('blade', V, F); mod(o, 'BEVEL', width=.011, segments=1); mod(o, 'TRIANGULATE'); mod(o, 'SUBSURF', subdivision_type='SIMPLE', levels=4); apply(o); w = verts(o) - c; f = fbm(w * 14); f2 = fbm(w * 50, 2); fl = ss(.03, .012, np.abs(w[:, 2] - .012 - .012 * np.sin(w[:, 1] * 16))) * ss(-.24, -.3, w[:, 1]) * ss(-1.34, -1.2, w[:, 1]); ed = ss(.07, .1, np.abs(w[:, 2] - .01)); k = mix(mix(col('1b1e27'), col('4c5464'), f * .6 + f2 * .4), col('a9b6c8'), ed * .7 * f2 + ed * .2); paint(o, mix(k, col('8fe6ff'), fl), col('3fb0ff')[None] * fl[:, None]); mod(o, 'DECIMATE', ratio=.3); apply(o); parts.append(tag(o, 'hand_r'))
    return b, parts, 'Azhazel', (.95, 1.3), .5

def make_imp(ice=False):
    hd = off(j('Head'), 0, -.03, .055); K = 1.32; sh = [ball((0, .03, .86), (.13, .11, .1)), ball((0, -.02, .97), (.15, .14, .12)), ball((0, .015, 1.15), (.165, .12, .14)), ball((0, .05, 1.25), (.19, .11, .09)), limb([(0, .03, 1.28), (0, -.02, 1.37), off(hd, 0, 0, .0)], [.08, .06, .06], 14, 4)]
    sh += [ball(off(hd, 0, .01, .1), (.125, .13, .12)), ball(off(hd, 0, -.06, .02), (.115, .1, .08)), ball(off(hd, 0, -.08, -.045), (.09, .075, .045)), ball(off(hd, 0, -.1, .115), (.11, .045, .03), (.3, 0, 0)), limb([off(hd, 0, -.12, .06), off(hd, 0, -.19, .035), off(hd, 0, -.23, .0)], [.026, .021, .009], 10, 4), limb([off(hd, 0, -.13, -.07), off(hd, 0, -.17, -.12)], [.022, .004], 8, 3)]
    for s in (1, -1):
        u, l, h, t, k, f = (j(q, s) for q in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot')); sh += [limb([off(hd, s * .1, .0, .07), off(hd, s * .23, .05, .12), off(hd, s * .37, .1, .2)], [.045, .036, .003], 12, 6), limb([off(u, -s * .05), u, lerp(u, l, .45), l], [.075, .07, .052, .043], 14, 5), limb([l, lerp(l, h, .35), h], [.045, .058, .036], 14, 5), limb([off(t, 0, 0, .04), lerp(t, k, .4), k], [.095, .09, .058], 14, 5), limb([k, lerp(k, f, .28), lerp(k, f, .7), off(f, 0, 0, .02)], [.06, .066, .04, .038], 14, 5), ball(off(f, 0, -.03, -.02), (.04, .07, .036))]; hand(s, .048, .0185, sh)
        for q in range(3): sh.append(limb([off(f, 0, -.05, -.03), off(f, s * (q - 1) * .045, -.13, -.032), off(f, s * (q - 1) * .06, -.19, -.045)], [.028, .023, .014], 9, 4))
    b = fuse(sh, .0064, 4); v, n = verts(b), norms(b); p = v.copy(); q = p - hd; m = fbm(p * 5 + 2); wr = fbm(p * A([22, 22, 50]), 3); d, _ = cells(p * 30); sc_ = ss(.55, .2, d); cr = ss(.017, .003, np.abs(fbm(p * 6 + 9, 3) - .5)) * np.clip(ss(.45, .62, fbm(p * 3 + 4)) + ss(.4, .5, np.abs(p[:, 0])) + np.exp(-(p[:, 0] / .13) ** 2 - ((p[:, 2] - 1.0) / .14) ** 2) * (n[:, 1] < 0), 0, 1)
    eye = sum(np.exp(-(((q[:, 0] - s * .055) / .031) ** 2 + ((q[:, 2] - .068 - .35 * (np.abs(q[:, 0]) - .055)) / .018) ** 2)) for s in (1, -1)) * (q[:, 1] < -.04); mo = np.exp(-((q[:, 2] + .025 - 4.5 * q[:, 0] ** 2) / .011) ** 2) * ss(.105, .09, np.abs(q[:, 0])) * (q[:, 1] < -.03); ear = ss(.15, .2, np.abs(q[:, 0])) * (q[:, 2] > .02) * ss(-.0, -.5, n[:, 1]); rib = np.sin(p[:, 2] * 130) * ss(1.05, 1.1, p[:, 2]) * ss(1.24, 1.2, p[:, 2]) * ss(.03, .06, np.abs(p[:, 0])) * ss(.17, .14, np.abs(p[:, 0]))
    setverts(b, v + n * (.007 * (wr - .5) + .005 * sc_ + .004 * rib - .012 * cr - .02 * eye - .02 * mo - .016 * ear)[:, None])
    pal, lv, hc = (('1f0d0c', '7a2c1c', 'c2684a'), ('ff5a12', 'ffd070'), ('1c1110', '8a5a3c')) if not ice else (('12202e', '3f6a88', 'a8cfe0'), ('38b8f0', 'e6fcff'), ('26455e', 'd8f4ff')); c = mix(col(pal[0]), col(pal[1]), ss(.2, .75, m * .5 + wr * .5)); c = mix(c, col(pal[2]), sc_ * .3 + .5 * np.exp(-(p[:, 0] / .11) ** 2) * (n[:, 1] < -.2) * ss(.88, .95, p[:, 2]) * ss(1.25, 1.15, p[:, 2])); c = mix(c, col(pal[0]), ear * .5); c = mix(c, col(lv[0]), cr); c = mix(c, col(lv[1]), ss(.6, 1, cr)); c = mix(c, col('140507'), np.clip(eye + mo, 0, 1) * .92); paint(b, c, col(lv[0])[None] * (cr * .85 + mo * .25)[:, None]); parts = []
    for s in (1, -1):
        dd = 'l' if s > 0 else 'r'; e = ball(off(hd, s * .055, -.095, .068), .0235, seg=14); apply(e); w = verts(e) - off(hd, s * .055, -.095, .068); r = np.abs(w[:, 0]); paint(e, mix(col('1a0a04'), col('ffd24a' if not ice else 'aef2ff'), ss(.003, .006, r)), col('ffa020' if not ice else '5fd8ff')[None] * (ss(.003, .006, r) * .9)[:, None]); parts.append(tag(e, 'Head'))
        parts.append(horn([off(hd, s * .06, -.03, .19), off(hd, s * .12, -.04, .28), off(hd, s * .13, .02, .37), off(hd, s * .08, .08, .43)], .034, *hc)) if not ice else parts.append(crystal(off(hd, s * .07, -.02, .18), (s * .55, .15, 1), .26, .036, 'Head', 3 + s, '3f86ac', 'dff6ff', .3))
        claws(parts, s, .07, .0115, *(('120b09', '7a5238') if not ice else ('2a4a60', 'd8f4ff')))
        for k in range(5): x = .018 + .019 * k; parts.append(spike(off(hd, s * x, -.158 + .55 * x + .4 * x * x * 8, -.012 + 4.5 * x * x), (0, -.15, -1), .034 if k % 2 else .045, .0072, 'Head')); parts.append(spike(off(hd, s * (x + .008), -.15 + .55 * x + 3 * x * x, -.045 + 4.5 * x * x), (0, -.15, 1), .03, .0065, 'Head'))
        parts += membrane(s, (.08, .13, 1.24), (.26, .26, 1.52), [(.62, .3, 1.42), (.58, .36, 1.1), (.34, .34, .9)], (.07, .14, 1.02), 'spine_03', pal[0], pal[1], lv[0], 5 + s, .4)
    for i in range(7): z = 1.33 - i * .055; parts.append(spike((0, .14 - .008 * abs(i - 3), z), (0, 1, .7), .09 - .008 * abs(i - 2), .016, 'spine_03' if i < 4 else 'spine_02', *hc) if not ice else crystal((0, .13 - .008 * abs(i - 3), z), (.2 * (-1) ** i, 1, .7), .13 - .01 * abs(i - 2), .02, 'spine_03' if i < 4 else 'spine_02', i, '3f86ac', 'dff6ff', .3))
    tl = limb([(0, .12, .87), (0, .24, .76), (.05, .38, .62), (.1, .5, .62), (.1, .58, .74)], [.045, .032, .023, .017, .01], 12, 7); parts.append(tag(plain(tl, pal[0], pal[1]), 'pelvis')); parts.append(spike((.1, .57, .73), (0, .5, 1), .12, .03, 'pelvis', *hc))
    parts.append(leather(ringband((0, .015, .89), (0, .04, 1), (.142, .122), .045, .012), 'pelvis', '2f1c14' if not ice else '2a2f38')); parts.append(rags(0, .01, .88, .6, (.14, .12), (.12, .14), -.6, .6, 14, 7, 4, '1c0f0d' if not ice else '1a2430', '5a2a1c' if not ice else '4a6478')); parts.append(rags(0, .02, .88, .62, (.142, .125), (.13, .15), 2.5, 3.78, 14, 7, 9, '1c0f0d' if not ice else '1a2430', '5a2a1c' if not ice else '4a6478'))
    return b, parts, 'Cryo imp' if ice else 'Ember imp', (.95, 1.2), .6
def make_cryoimp(): return make_imp(True)

# ---- the citadel's people: cloth, brass and stopped clocks
def dial(at, r, ax, bone, lit='ffd98a', glow=.5):                                        # a small clock face let into metal
    at, ax = A(at, float), A(ax, float); ax /= np.linalg.norm(ax); q = np.array(Vector((0, 0, 1)).rotation_difference(Vector(ax)).to_matrix()); n = 44; V, F = [tuple(at + ax * .006)], []
    for i in range(1, 9):
        for k in range(n): a = k / n * 6.2832; V.append(tuple(at + ax * .006 * (1 - (i / 8) ** 4) + q @ A([math.cos(a), math.sin(a), 0]) * r * i / 8))
    F += [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)] + [(1 + i * n + k, 1 + (i + 1) * n + k, 1 + (i + 1) * n + (k + 1) % n, 1 + i * n + (k + 1) % n) for i in range(7) for k in range(n)]
    o = mesh_obj('dial', V, F); mod(o, 'SUBSURF', subdivision_type='SIMPLE', levels=2); apply(o); w = (verts(o) - at) @ q; rr = np.hypot(w[:, 0], w[:, 1]) / r; an = np.arctan2(w[:, 0], w[:, 1]); tick = (rr > .72) * (rr < .9) * ss(.86, .95, np.cos(an * 12)); hnd = np.zeros(len(w))
    for a_, L in ((.6, .68), (2.7, .45)): d = segdist(np.c_[w[:, :2], np.zeros(len(w))], (0, 0, 0), (math.sin(a_) * L * r, math.cos(a_) * L * r, 0)); hnd = np.maximum(hnd, ss(.075 * r, .045 * r, d))
    dk = np.clip(tick + hnd, 0, 1); paint(o, mix(col('e8d6a8') * (1 - .3 * ss(.5, 1, rr))[:, None], col('17120c'), dk), col(lit)[None] * ((1 - dk) * glow)[:, None]); return [tag(o, bone), iron(ringband(at, ax, r, .02, .012, 30), bone, '94733c', .15)]
def slim(k=1.):
    hd = off(j('Head'), 0, -.01, .055); sh = [ball((0, .035, .86), (.14 * k, .115 * k, .11)), ball((0, .01, 1.0), (.125 * k, .102 * k, .15)), ball((0, .005, 1.18), (.168 * k, .125 * k, .14)), limb([(0, .02, 1.28), (0, -.03, 1.36), off(hd, 0, 0, .02)], [.072, .055, .052], 14, 4), ball(off(hd, 0, 0, .065), (.08, .098, .1)), ball(off(hd, 0, -.045, .01), (.058, .058, .058))]
    for s in (1, -1):
        u, l, h, t, k_, f = (j(q, s) for q in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot')); sh += [limb([off(u, -s * .05), u, lerp(u, l, .5), l], [.075, .07, .06, .049], 14, 5), limb([l, lerp(l, h, .35), h], [.05, .052, .034], 14, 5), limb([off(t, 0, 0, .04), lerp(t, k_, .4), lerp(t, k_, .85), k_], [.1, .1, .083, .066], 16, 5), limb([k_, lerp(k_, f, .25), lerp(k_, f, .6), off(f, 0, 0, .02)], [.07, .074, .054, .046], 14, 5), ball(off(f, 0, -.065, -.03), (.046, .115, .04)), ball(off(f, 0, .02, -.02), (.042, .05, .05))]; hand(s, .042, .0155, sh)
    return sh, hd
def cloth_skin(b, c1, c2, wrapc, skin='2a2430', skin2='4a4254'):                        # folds on the body, bindings at shin and forearm
    v, n = verts(b), norms(b); p = v.copy(); x = np.abs(p[:, 0]); h0 = abs(j('hand')[0]); arm = ss(.17, .2, x) * (p[:, 2] > 1.1); hnd = ss(h0 - .03, h0 - .01, x); wrap = np.clip(ss(.44, .4, p[:, 2]) * (p[:, 2] > .1) + arm * ss(.4, .42, x) * (1 - hnd), 0, 1); ax = np.where(arm > .5, p[:, 0] + .35 * p[:, 1] * np.sign(p[:, 0]), p[:, 2] + .3 * p[:, 0]); bd = np.sin(ax * 200 + 2 * fbm(p * 9)); fold = fbm(p * A([20, 20, 7]) + 3); fd = np.sin(p[:, 0] * 46 + p[:, 1] * 30 + 6 * fold) * (1 - wrap); setverts(b, v + n * (.004 * wrap * ss(-.6, .5, bd) + .006 * fd + .006 * (fold - .5))[:, None]); c = mix(col(c1), col(c2), ss(.2, .85, fold * .7 + .15 * fd + .1)); c = mix(c, col(wrapc) * (.55 + .5 * ss(-.8, .2, bd))[:, None], wrap); c = mix(c, mix(col(skin), col(skin2), fbm(p * 25)), hnd); c = mix(c, col('14121a'), (p[:, 2] < .1) * .9); c = mix(c, col('07060b'), ((p[:, 2] > 1.42) & (x < .14)) * 1.); paint(b, c)
def hood(hd, c1, c2, trim='94733c', deep=.09, k=1.):
    o = fuse([ball(off(hd, 0, .02, .075), (.112 * k, .126 * k, .13 * k)), ball(off(hd, 0, .085, .01), (.1 * k, .09 * k, .13 * k)), ball(off(hd, 0, -.06, .155), (.05 * k, .08 * k, .045 * k), (.35, 0, 0)), ball(off(hd, 0, .02, -.055), (.13 * k, .118 * k, .065 * k))], .0055, 3); v, n = verts(o), norms(o); q = v - hd; e = (q[:, 0] / (.07 * k)) ** 4 + ((q[:, 2] - .05) / (.086 * k)) ** 4; fr = q[:, 1] < 0; op = np.exp(-e) * fr; rim = np.exp(-((e - 1.7) / .55) ** 2) * fr * (q[:, 1] < -.02); fo = np.sin(np.arctan2(q[:, 0], q[:, 2] - .05) * 11 + 5 * fbm(q * 9)); setverts(o, v + n * (.005 * fo * (1 - rim) + .005 * rim)[:, None] + op[:, None] * A([0, deep, 0])); paint(o, mix(mix(mix(col(c1), col(c2), fbm(q * 22) * .6 + .2 * fo + .1), col('07060b'), op), col(trim), rim * .85)); return tag(o, 'Head')
def make_assassin():
    sh, hd = slim(1.02); b = fuse(sh, .0062, 5); cloth_skin(b, '15131f', '3a3552', '54497a'); parts = []; PC, PL = ('17151f', '3d3a50', '9a7a44'), 'a884ff'; parts.append(hood(hd, '1a1528', '453a68', deep=.05)); 
    m = fuse([ball(off(hd, 0, -.052, .045), (.064, .055, .082)), ball(off(hd, 0, -.075, -.01), (.042, .042, .045))], .0045, 3); q = verts(m) - hd; sl = sum(np.exp(-(((q[:, 0] - s * .03) / .02) ** 2 + ((q[:, 2] - .055 - .3 * (np.abs(q[:, 0]) - .03)) / .0065) ** 2)) for s in (1, -1)) * (q[:, 1] < -.05); ln = np.exp(-(q[:, 0] / .0025) ** 2) * (q[:, 1] < 0); setverts(m, verts(m) - norms(m) * (.011 * sl + .003 * ln)[:, None]); paint(m, mix(mix(mix(col('8c7a58'), col('e6dcc4'), ss(.3, .7, fbm(q * 28))), col('3a2c1c'), ln * .8), col('c9a4ff'), sl), col('b080ff')[None] * sl[:, None]); parts.append(tag(m, 'Head'))
    for s in (1, -1):
        dd = 'l' if s > 0 else 'r'; u, l, h, t, k, f = (j(q_, s) for q_ in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot'))
        for i in range(3): parts.append(plate([ball(off(u, s * (.0 + .052 * i), 0, .06 - .02 * i), (.092 - .008 * i, .105 - .008 * i, .04), (0, s * (.3 + .25 * i), 0))], 'clavicle_' + dd, .005, PC, PL, 0, i)); 
        parts.append(plate([limb([lerp(l, h, .2), lerp(l, h, .5), lerp(l, h, .88)], [.062, .07, .05], 16, 5)], 'lowerarm_' + dd, .0048, PC, PL, 1., 11 + s)); parts.append(plate([limb([off(k, 0, -.012, .03), lerp(k, f, .4), lerp(k, f, .8)], [.076, .086, .062], 16, 5)], 'calf_' + dd, .005, PC, PL, .8, 19)); parts.append(plate([ball(off(lerp(t, k, .4), s * .04, -.03, 0), (.08, .085, .13))], 'thigh_' + dd, .0055, PC, PL, 0, 5))
        c = lerp(j('hand', s), j('middle_01', s), .75) + A([0, 0, -.03]); hn = limb([off(c, 0, .1), off(c, 0, -.09)], [.015, .015], 9, 3); parts.append(leather(hn, 'hand_' + dd, '2a1c2c')); parts.append(iron(ringband(off(c, 0, -.1), (0, 1, 0), (.022, .036), .016, .014, 14), 'hand_' + dd, '94733c', .15)); bl = [(-.11, -.024), (-.11, .024), (-.34, .036), (-.56, .078), (-.74, .16), (-.6, .035), (-.38, -.018)]; m_ = len(bl); V = [(c[0] + e, c[1] + y, c[2] + z) for e in (-.006, .006) for y, z in bl]; F = [tuple(range(m_)), tuple(range(2 * m_ - 1, m_ - 1, -1))] + [(i, i + m_, (i + 1) % m_ + m_, (i + 1) % m_) for i in range(m_)]; o = mesh_obj('blade', V, F); mod(o, 'TRIANGULATE'); mod(o, 'SUBSURF', subdivision_type='SIMPLE', levels=3); apply(o); w = verts(o) - c; ed = fbm(w * 40); fl = ss(.012, .004, np.abs(w[:, 2] - .006 - .3 * np.maximum(0, -w[:, 1] - .36) ** 1.5)) * ss(-.13, -.2, w[:, 1]) * ss(-.62, -.5, w[:, 1]); paint(o, mix(mix(col('4a4c5c'), col('b8bccc'), ed), col('d8c0ff'), fl), col('a070ff')[None] * fl[:, None]); mod(o, 'DECIMATE', ratio=.3); parts.append(tag(o, 'hand_' + dd))
    parts.append(plate([ball((0, -.045, 1.2), (.165, .105, .105)), ball((0, .06, 1.2), (.16, .09, .13))], 'spine_03', .0052, PC, PL, 0, 2)); parts += dial((0, -.158, 1.2), .046, (0, -1, .12), 'spine_03', 'c9a4ff', .5)
    for i in range(4): parts.append(plate([ball((0, .005, 1.07 - .045 * i), (.134 + .004 * i, .112 + .003 * i, .025))], 'spine_02' if i < 2 else 'spine_01', .0048, PC, PL, 0, 30 + i))
    parts.append(leather(ringband((0, .015, .895), (0, 0, 1), (.15, .125), .05, .012), 'pelvis', '2a1c2c')); 
    for i in range(6): a = (i - 2.5) * .55; parts.append(iron(ringband((.16 * math.sin(a), .015 - .137 * math.cos(a), .87 - .02 * (i % 2)), (math.sin(a), -math.cos(a), 0), .012, .01, .007, 10), 'pelvis', '94733c', .2))
    parts.append(rags(0, .02, 1.37, 1.17, (.1, .085), (.2, .165), -3.1, 3.1, 60, 8, 14, '3a1f58', '8a5ab8', .09, 'spine_03'))
    for s in (1, -1): parts.append(rags(s * .06, .13, 1.32, .72, (.05, .03), (.09, .16), math.pi - .7, math.pi + .7, 10, 16, 23 + s, '3a1f58', '8a5ab8', .16, 'spine_03'))
    parts.append(rags(0, .01, .89, .42, (.15, .125), (.15, .19), -.45, .45, 16, 12, 5, '1a1528', '4a3f70')); parts.append(rags(0, .03, .89, .36, (.15, .125), (.2, .22), 2.35, 3.93, 24, 12, 9, '1a1528', '4a3f70'))
    return b, parts, 'Chrono assassin', (.95, 1.22), .62
def make_magus():
    sh, hd = slim(1.04); b = fuse(sh, .0064, 5); cloth_skin(b, '221a3a', '51408a', '7a6638', '6a6070', 'b0a4a8'); parts = [hood(hd, '241a40', '5a469a', deep=.095, k=1.12)]; R1, R2 = '221a3a', '56449a'
    for s in (1, -1): e = ball(off(hd, s * .03, -.099, .05), (.0145, .009, .0075), seg=10); paint(e, col('fff0c8'), col('ffc860')); parts.append(tag(e, 'Head'))
    be = [limb([off(hd, x, -.06, -.02), off(hd, x * 1.5, -.13, -.13), off(hd, x * 1.2, -.12, -.27 - .05 * (i % 3)), off(hd, x * .6, -.13, -.4 - .07 * (i % 2))], [.02, .026, .018, .002], 8, 6) for i, x in enumerate(np.linspace(-.05, .05, 7))]; o = fuse(be, .0045, 1); w = verts(o); st = np.sin(w[:, 0] * 300 + 4 * fbm(w * 14)); setverts(o, w + norms(o) * (.003 * st)[:, None]); paint(o, mix(col('8a8494'), col('e8e2ea'), .5 + .35 * st)); parts.append(tag(o, 'neck_01'))
    parts.append(rags(0, .02, 1.37, 1.04, (.11, .095), (.31, .225), -3.1, 3.1, 72, 11, 14, '2e2152', '6f58b8', .06, 'spine_03'))
    for i in range(16): a = i / 16 * 6.2832; parts.append(iron(ball((.285 * math.sin(a), .02 - .205 * math.cos(a), 1.08), (.012, .012, .017), seg=8), 'spine_03', 'a8843f', .1))
    for k, (z1, r1, sd, a, c) in enumerate(((.07, .31, 3, .32, (R1, R2)), (.2, .325, 9, .75, ('171226', '3a2f66')))): parts.append(rags(0, .025, .97, z1, (.14 + .012 * k, .118 + .012 * k), (r1, r1 * .86), a, 6.2832 - a, 58, 17, sd, *c, .09))
    parts.append(rags(0, .0, .97, .1, (.145, .125), (.17, .27), -.34, .34, 14, 15, 5, 'a8843f', 'e0c078', .04)); parts.append(leather(ringband((0, .012, .965), (0, 0, 1), (.152, .128), .06, .012), 'spine_01', '3f2919')); parts += dial((0, -.176, .965), .042, (0, -1, 0), 'spine_01', 'ffd98a', .55)
    for s in (1, -1):
        dd = 'l' if s > 0 else 'r'; l, h = j('lowerarm', s), j('hand', s); o = limb([off(l, -s * .06), lerp(l, h, .35), lerp(l, h, .86)], [.066, .085, .115], 22, 8); w = verts(o); fo = np.sin(np.arctan2(w[:, 1] - l[1], w[:, 2] - l[2]) * 7 + 3 * fbm(w * 9)); setverts(o, w + norms(o) * (.007 * fo)[:, None]); cf = ss(.78, .82, np.abs(w[:, 0] - l[0]) / abs(h[0] - l[0])); paint(o, mix(mix(col(R1), col(R2), .45 + .3 * fo), col('b8934a'), cf)); parts.append(tag(o, 'lowerarm_' + dd)); parts.append(rags(lerp(l, h, .74)[0], l[1], l[2] - .05, l[2] - .34, (.075, .07), (.07, .05), -3.1, 3.1, 20, 8, 44 + s, R1, R2, .1, 'lowerarm_' + dd))
    # behind the shoulders a broken clock ring turns no more
    C = A([0, .2, 1.42]); parts.append(iron(ringband(C, (0, 1, 0), .33, .02, .03, 60), 'spine_03', 'a8843f', .12)); parts.append(iron(ringband(C, (0, 1, 0), .25, .012, .012, 50), 'spine_03', 'a8843f', .12)); parts.append(iron(limb([(0, .1, 1.27), (0, .2, 1.3), C], [.018, .016, .014], 8, 3), 'spine_03', '7a6638', .3))
    for i in range(12): a = i / 12 * 6.2832; d = A([math.sin(a), 0, math.cos(a)]); parts.append(iron(limb([C + d * .25, C + d * .33], [.011, .013], 7, 2), 'spine_03', 'a8843f', .12)); parts.append(spike(C + d * .355, d, .11 if i % 3 == 0 else .055, .017, 'spine_03', '7a5a28', 'f0d494'))
    for a, L in ((.5, .235), (4.4, .17)): d = A([math.sin(a), 0, math.cos(a)]); o = limb([C, C + d * L * .7, C + d * L], [.009, .015, .002], 7, 4); parts.append(tag(paint(o, col('fff0c8'), col('ffc860') * .7), 'spine_03'))
    # staff, and an hourglass in its crook
    c = lerp(j('hand', -1), j('middle_01', -1), .78) + A([0, 0, -.025]); o = limb([off(c, 0, .62), off(c, 0, .0, .006), off(c, 0, -.62)], [.013, .015, .016], 10, 7); w = verts(o); paint(o, mix(col('2a1f1a'), col('6a5040'), fbm(w * A([50, 8, 50])))); parts.append(tag(o, 'hand_r')); H = off(c, 0, -.8)
    for s in (1, -1): parts.append(iron(limb([off(c, 0, -.6), off(H, 0, .07, s * .1), off(H, 0, -.06, s * .115), off(H, 0, -.17, s * .05)], [.014, .013, .011, .003], 9, 6), 'hand_r', 'a8843f', .12)); parts.append(iron(ringband(off(H, 0, s * .1), (0, 1, 0), .05, .014, .012, 18), 'hand_r', 'a8843f', .12)); g_ = limb([H, off(H, 0, s * .03), off(H, 0, s * .07), off(H, 0, s * .098)], [.009, .032, .046, .044], 16, 5); w = verts(g_); t = np.abs(w[:, 1] - H[1]); sd = ss(.05, .06, t) if s > 0 else ss(.05, .03, t); paint(g_, mix(col('8f7fd0'), col('ffe0a0'), sd), mix(col('6a50d0'), col('ffc860'), sd) * .75); parts.append(tag(g_, 'hand_r'))
    return b, parts, 'Timeworn magus', (.95, 1.15), .74
def make_shade():
    sh, hd = slim(.92); b = fuse(sh, .0062, 5); cloth_skin(b, '0f1020', '2c2f4e', '3f4a72', '1c2036', '4a5a8a'); parts = [hood(hd, '12142a', '363c66', '3f4a72', .06)]
    m = fuse([ball(off(hd, 0, -.05, .045), (.06, .05, .08)), ball(off(hd, 0, -.066, -.012), (.038, .036, .04))], .0044, 3); q = verts(m) - hd; ho = sum(np.exp(-(((q[:, 0] - s * .025) / .0135) ** 2 + ((q[:, 2] - .055) / .017) ** 2)) for s in (1, -1)) * (q[:, 1] < -.04); cr = ss(.009, .0, np.abs(fbm(q * 14 + 3) - .5)) * ss(-.03, .02, q[:, 0]) * (q[:, 1] < 0); tr = np.exp(-((q[:, 0] - .025) / .004) ** 2) * ss(.035, .02, q[:, 2]) * ss(-.05, -.02, q[:, 2]) * (q[:, 1] < -.04); setverts(m, verts(m) - norms(m) * (.014 * ho + .004 * cr)[:, None]); paint(m, mix(mix(mix(col('a8a4b0'), col('f0ecee'), fbm(q * 22)), col('17131c'), np.clip(cr * .85 + tr * .8, 0, 1)), col('5fd8ff'), ho), col('4fc8ff')[None] * (ho + cr * .35)[:, None]); parts.append(tag(m, 'Head'))
    parts.append(rags(0, .02, 1.37, 1.08, (.105, .09), (.25, .19), -3.1, 3.1, 56, 9, 14, '12142a', '3a4070', .08, 'spine_03')); parts.append(rags(0, .05, 1.34, .28, (.13, .06), (.33, .26), 1.75, 4.53, 40, 20, 21, '0d0f20', '333a66', .13, 'shroud'))
    for k, (z1, r1, sd) in enumerate(((.3, .23, 3), (.52, .24, 9))): parts.append(rags(0, .025, .95, z1, (.135 + .01 * k, .115 + .01 * k), (r1, r1 * .85), .5 + .2 * k, 5.78 - .2 * k, 46, 12, sd, '0d0f20', '333a66', .12))
    parts.append(leather(ringband((0, .012, .95), (0, 0, 1), (.142, .12), .045, .012), 'spine_01', '1f2338')); parts.append(iron(ringband((0, -.13, .95), (0, 1, 0), .022, .014, .009, 16), 'spine_01', '8a92a8', .1))
    for s in (1, -1):
        dd = 'l' if s > 0 else 'r'; l, h = j('lowerarm', s), j('hand', s)
        for k in range(3): c = lerp(l, h, .2 + .24 * k); parts.append(rags(c[0], c[1], c[2] - .035, c[2] - .2 - .04 * k, (.04, .045), (.045, .055), k * 1.6, k * 1.6 + 1.6, 6, 6, 60 + k + (9 if s > 0 else 0), '0d0f20', '333a66', .15, 'lowerarm_' + dd))
        for q_ in (.3, .85): parts.append(iron(ringband(lerp(l, h, q_), h - l, .056 if q_ < .5 else .042, .014, .008), 'lowerarm_' + dd, '8a92a8', .1))
    c = lerp(j('hand', -1), j('middle_01', -1), .78) + A([0, 0, -.025]); parts.append(leather(limb([off(c, 0, .09), off(c, 0, -.08)], [.013, .013], 8, 3), 'hand_r', '1f2338')); parts.append(crystal(off(c, 0, -.1), (0, -1, 0), .46, .032, 'hand_r', 2, '2f4aa0', 'c8f0ff', .5)); parts.append(iron(limb([off(c, 0, -.09, -.06), off(c, 0, -.1), off(c, 0, -.09, .06)], [.006, .014, .006], 8, 3), 'hand_r', '8a92a8', .1))
    return b, parts, 'Shade initiate', (.95, 1.25), .7

# ------------------------------------------------------------------ build
hi, parts, label, (SAT, VAL), ROUGH = globals()['make_' + WHAT]()
for q in parts: apply(q)
import bmesh
for q in parts:                                  # faces outward, or the bake comes out black
    bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(q.data); bm.free()
def dup(o): c = o.copy(); c.data = o.data.copy(); sc.collection.objects.link(c); return c
def ntri(o): return sum(len(f.vertices) - 2 for f in o.data.polygons)
T = SPEC['tris']; lowb = dup(hi); lp = [dup(q) for q in parts]; kp = sum(ntri(q) for q in lp if q.get('keep')); pn = sum(ntri(q) for q in lp) - kp; share = {'wraith': .62, 'wraithlord': .64, 'cactus': .3, 'bones': .4, 'raider': .55, 'orc': .42, 'warchief': .58, 'yeti': .5, 'yetiling': .5, 'golem': .86, 'goleling': .86, 'frostmaw': .86, 'cyclops': .52, 'stalker': .35, 'fiend': .55, 'azhazel': .66, 'imp': .52, 'cryoimp': .52, 'assassin': .68, 'magus': .74, 'shade': .66}[WHAT] * T - kp
for q in lp:
    if q.get('keep'): continue
    k = min(1, (share / pn) * (2.2 if ntri(q) < 300 else .82 if ntri(q) > 3000 else 1.25))
    if k < 1: mod(q, 'DECIMATE', ratio=max(.02, k))
mod(lowb, 'DECIMATE', ratio=min(1, max(.35 * T, T - sum(ntri(q) for q in lp)) / ntri(lowb)))
def groups(o, W):
    names = list(W); M = np.stack([W[k] for k in names], 1); M = M / (M.sum(1, keepdims=True) + 1e-12); M = np.where(M < .05, 0, M); keep = np.sort(M, 1)[:, -4:-3] if M.shape[1] > 4 else 0; M = np.where(M < keep, 0, M); M /= M.sum(1, keepdims=True) + 1e-9
    for i, k in enumerate(names):
        ids = np.nonzero(M[:, i] > 0)[0]
        if len(ids):
            g = o.vertex_groups.new(name=k)
            for t in ids: g.add([int(t)], float(M[t, i]), 'REPLACE')
groups(lowb, weights(verts(lowb), 7 if WHAT == 'bones' else 1))
for q in lp:
    if 'bone' in q.keys() and not (q.get('cloth') and q['bone'] in ('spine_03', 'shroud')): q.vertex_groups.new(name=q['bone']).add(range(len(q.data.vertices)), 1, 'REPLACE')
    elif q.get('bone') == 'shroud': p = verts(q); d = ss(1.1, .8, p[:, 2]); groups(q, {'spine_02': (1 - d), 'pelvis': d})
    elif q.get('auto'): groups(q, weights(verts(q)))
    elif q.get('bone') == 'spine_03':                                                    # a mantle: follows the shoulders at its sides
        p = verts(q); a = ss(.1, .24, np.abs(p[:, 0])) * .6; groups(q, {'spine_03': 1 - a, 'clavicle_l': a * (p[:, 0] > 0), 'clavicle_r': a * (p[:, 0] < 0)})
    else:                                                                                # skirts hang from the belt and swing with the thighs
        p = verts(q); d = ss(.92, .62, p[:, 2]) * .75; r_ = ss(-.09, .09, p[:, 0]); groups(q, {'pelvis': 1 - d, 'thigh_l': d * r_, 'thigh_r': d * (1 - r_)})
low = join([lowb] + lp, label); high = join([hi] + parts, 'high')
for o in (low, high): o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.update()
print('HIGH', len(high.data.polygons), 'LOW tris', ntri(low), flush=True)
for o in bpy.context.selected_objects: o.select_set(False)
low.select_set(True); bpy.context.view_layer.objects.active = low
while low.data.uv_layers: low.data.uv_layers.remove(low.data.uv_layers[0])
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
SZ = SPEC['sz']; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1; sc.render.threads_mode = 'FIXED'; sc.render.threads = 5
hm = bpy.data.materials.new('hi'); hm.use_nodes = True; nt = hm.node_tree; em = nt.nodes.new('ShaderNodeEmission'); at = nt.nodes.new('ShaderNodeVertexColor'); nt.links.new(at.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], next(k for k in nt.nodes if k.type == 'OUTPUT_MATERIAL').inputs[0]); high.data.materials.clear(); high.data.materials.append(hm)
mat = bpy.data.materials.new(label); mat.use_nodes = True; nl = mat.node_tree; bs = next(k for k in nl.nodes if k.type == 'BSDF_PRINCIPLED'); low.data.materials.clear(); low.data.materials.append(mat); node = nl.nodes.new('ShaderNodeTexImage'); nl.nodes.active = node
high.select_set(True); bk = dict(use_selected_to_active=True, cage_extrusion=.014, max_ray_distance=.04, margin=8)
def bake(kind, nm, srgb, **k):
    im = bpy.data.images.new(nm, SZ, SZ, alpha=False); im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; node.image = im; bpy.ops.object.bake(type=kind, **bk, **k); a = np.empty(SZ * SZ * 4, np.float32); im.pixels.foreach_get(a); return im, a.reshape(-1, 4)
at.layer_name = 'Col'; ci, ca = bake('EMIT', 'col', True)
at.layer_name = 'Glow'; gi, ga = bake('EMIT', 'glow', True)
ni, _ = bake('NORMAL', 'nrm', False, normal_space='TANGENT')
sc.cycles.samples = 16; wd = bpy.data.worlds.new('w'); sc.world = wd; wd.light_settings.distance = .22
_, ao = bake('AO', 'ao', False)
AF = .8 if 'yeti' in WHAT else .3; ca[:, :3] *= np.clip(AF + (1.12 - AF) * ao[:, :1], 0, 1.05); lum = ca[:, :3] @ np.array([.3, .59, .11]); ca[:, :3] = (lum[:, None] + (ca[:, :3] - lum[:, None]) * SAT) * VAL; ci.pixels.foreach_set(ca.ravel()); ci.update()
for i in (ci, ni, gi): i.filepath_raw = os.path.join(OUT, WHAT + '_' + i.name + '.png'); i.file_format = 'PNG'; i.save()
def texnode(im): t = nl.nodes.new('ShaderNodeTexImage'); t.image = im; return t
nl.nodes.remove(node); nl.links.new(texnode(ci).outputs[0], bs.inputs['Base Color']); nm = nl.nodes.new('ShaderNodeNormalMap'); nl.links.new(texnode(ni).outputs[0], nm.inputs['Color']); nl.links.new(nm.outputs[0], bs.inputs['Normal'])
bs.inputs['Roughness'].default_value = ROUGH; bs.inputs['Metallic'].default_value = 0
if ga[:, :3].max() > .02: nl.links.new(texnode(gi).outputs[0], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 1
bpy.data.objects.remove(high)
for a in list(low.data.color_attributes): low.data.color_attributes.remove(a)
low.parent = rig; low.modifiers.new('a', 'ARMATURE').object = rig
# only the hips travel; every other bone keeps this body's own proportions
def curves(act):
    for la in act.layers:
        for st in la.strips:
            for bag in st.channelbags: yield bag
for act in bpy.data.actions:
    for bag in curves(act):
        for fc in list(bag.fcurves):
            if fc.data_path.endswith('location') and not any(q in fc.data_path for q in ('"pelvis"', '"root"')): bag.fcurves.remove(fc)
            elif fc.data_path.endswith('scale'): bag.fcurves.remove(fc)
def pose(act):
    rig.animation_data_create(); rig.animation_data.action = act
    if act and act.slots: rig.animation_data.action_slot = act.slots[0]
def export(name):
    rig.animation_data.action = None
    kw = dict(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', export_animations=True, export_animation_mode='ACTIONS', export_image_format='JPEG', export_jpeg_quality=90, export_yup=True, export_tangents=False, export_apply=False, export_optimize_animation_size=True, export_force_sampling=True, export_frame_step=2)
    ok = bpy.ops.export_scene.gltf.get_rna_type().properties.keys(); bpy.ops.export_scene.gltf(**{k: v for k, v in kw.items() if k in ok}); print('WROTE', name, os.path.getsize(kw['filepath']) // 1024, 'KB', flush=True)
rig.animation_data_create()
for t in list(rig.animation_data.nla_tracks): rig.animation_data.nla_tracks.remove(t)
if PREVIEW:
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3.2; sun.rotation_euler = (.7, .3, -.6); sc.collection.objects.link(sun)
    wd.use_nodes = True; bg = next(k for k in wd.node_tree.nodes if k.type == 'BACKGROUND'); bg.inputs[0].default_value = (.5, .6, .7, 1); bg.inputs[1].default_value = .7
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60; sc.cycles.samples = 14; sc.cycles.use_denoising = False; sc.render.resolution_x = 460; sc.render.resolution_y = 520
    sc.view_settings.view_transform = 'Standard'; ACT = {a.name: a for a in bpy.data.actions}
    for i, (a, cn, t, D, z) in enumerate([(-.5, 'Idle_Loop', .1, 4.6, .85), (0, None, 0, 4.9, .85), (-2.6, 'Idle_Loop', .1, 4.6, .85), (-.35, 'Idle_Loop', .1, 1.75, 1.32), (-.8, 'Jog_Fwd_Loop', .3, 4.6, .85), (-.8, 'Sword_Attack', .35, 4.8, .85), (-.8, 'Sword_Attack', .55, 4.8, .85), (-.8, 'Death01', 1, 4.8, .5)]):
        pose(ACT[cn] if cn else None)
        for pb in rig.pose.bones: pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0)
        sc.frame_set(round(ACT[cn].frame_range[1] * t) if cn else 0); c = Vector((0, 0, z)); cam.location = c + Vector((math.sin(a) * D, -math.cos(a) * D, .35)); cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(OUT, '%s_p%d.png' % (WHAT, i)); bpy.ops.render.render(write_still=True)
    pose(None)
for pb in rig.pose.bones: pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0)
export('tm_' + WHAT)
for o in bpy.context.selected_objects: o.select_set(False)
m = low.modifiers.new('d', 'DECIMATE'); m.ratio = .45; bpy.context.view_layer.objects.active = low; bpy.ops.object.modifier_move_to_index(modifier='d', index=0); bpy.ops.object.modifier_apply(modifier='d')
for i in (ci, ni, gi): i.scale(512, 512)
export('tm_' + WHAT + '_lite')
