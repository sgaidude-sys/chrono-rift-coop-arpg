"""Sculpts, paints, rigs and animates the Ashenvale Meadows and Whisperwood creatures, and the beasts of the Catacombs and Badlands (no paid assets, no downloads).

    blender -b -P tools/meadow_mobs.py -- slime|ooze|toad|wasp|viper|matriarch|spider|birb|tar|bat|raptor|prickle|sandwasp|sandqueen|gulper|glub|squidle|scolitex|oculi|xblob|drake|whelp|scorchmane <out_dir> [preview]

Each creature is primitives fused by a voxel remesh, displaced and coloured per vertex in numpy, then baked
onto a ~6.5k triangle copy (1024 px colour + normal + glow). Writes tm_<name>.glb and tm_<name>_lite.glb
with the clips the game expects: Idle_Loop, Jog_Fwd_Loop, Sword_Attack, Hit_Chest, Death01.
Front is -Y, up is +Z, one unit is roughly one metre.
"""
import bpy, sys, os, math, numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler
WHAT, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
PREVIEW = 'preview' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.fps = 30
R = np.random.default_rng(7)

# ------------------------------------------------------------------ helpers
def fract(x): return x - np.floor(x)
def h3(i): return fract(np.sin(i @ np.array([127.1, 311.7, 74.7])) * 43758.5453)
def vnoise(p):
    i = np.floor(p); f = p - i; f = f * f * (3 - 2 * f); out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * h3(i + np.array([dx, dy, dz]))
    return out
def fbm(p, o=4):
    a, s, t = .5, 0, 0
    for k in range(o): s = s + a * vnoise(p * 2 ** k + k * 7.3); t += a; a *= .5
    return s / t
def cells(p, jitter=.85):                       # distance to the nearest of a jittered grid of points, and that point's id
    i = np.floor(p); best = np.full(len(p), 9.); ident = np.zeros(len(p))
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = i + np.array([dx, dy, dz]); q = c + .5 + jitter * (np.stack([h3(c), h3(c + 17.), h3(c + 31.)], 1) - .5)
                d = np.linalg.norm(p - q, axis=1); m = d < best; best = np.where(m, d, best); ident = np.where(m, h3(c + 5.), ident)
    return best, ident
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): t = np.asarray(t)[..., None] if np.ndim(t) else t; return np.asarray(a) * (1 - t) + np.asarray(b) * t
def col(h): return np.array([int(h[k:k + 2], 16) / 255 for k in (0, 2, 4)])
def lin(c): return np.where(c <= .04045, c / 12.92, ((np.clip(c, 0, 1) + .055) / 1.055) ** 2.4)

def mesh_obj(name, v, f):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in v], [], f); me.update(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def ball(c, r, rot=(0, 0, 0), seg=28):
    r = (r, r, r) if np.isscalar(r) else r
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=1); o = bpy.context.object
    o.matrix_world = Matrix.LocRotScale(Vector(c), Euler(rot), Vector(r)); return o
def limb(pts, rad, seg=14, sub=7):              # a smooth tube through points with a radius at each, capped
    P = [np.array(p, float) for p in pts]; n = len(P); ring, V, F = [], [], []
    def cr(i, t):
        a, b, c, d = P[max(0, i - 1)], P[i], P[min(n - 1, i + 1)], P[min(n - 1, i + 2)]
        return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
    path = [(cr(i, k / sub), rad[i] + (rad[i + 1] - rad[i]) * k / sub) for i in range(n - 1) for k in range(sub)] + [(P[-1], rad[-1])]
    up = np.array([.13, .31, .94]); L = len(path)
    for j, (c, r) in enumerate(path):
        t = path[min(L - 1, j + 1)][0] - path[max(0, j - 1)][0]; t = t / (np.linalg.norm(t) + 1e-9); x = np.cross(t, up); x /= np.linalg.norm(x) + 1e-9; y = np.cross(t, x); up = np.cross(x, t) if False else up
        for s in range(seg): a = s / seg * 2 * math.pi; V.append(c + (x * math.cos(a) + y * math.sin(a)) * r)
    for j in range(L - 1):
        for s in range(seg): a, b = j * seg + s, j * seg + (s + 1) % seg; F.append((a, b, b + seg, a + seg))
    t0 = path[0][0] - path[1][0]; t1 = path[-1][0] - path[-2][0]
    V += [path[0][0] + t0 / (np.linalg.norm(t0) + 1e-9) * path[0][1] * .6, path[-1][0] + t1 / (np.linalg.norm(t1) + 1e-9) * path[-1][1] * .6]; A, B = len(V) - 2, len(V) - 1
    for s in range(seg): F.append((A, (s + 1) % seg, s)); F.append((B, (L - 1) * seg + s, (L - 1) * seg + (s + 1) % seg))
    o = mesh_obj('limb', V, F); return o
def apply(o):
    o.data.transform(o.matrix_world); o.matrix_world = Matrix(); o.data.update(); return o
def join(objs, name):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: apply(o); o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    objs[0].name = name; return objs[0]
def mod(o, kind, **k):
    bpy.context.view_layer.objects.active = o; m = o.modifiers.new('m', kind)
    for a, b in k.items(): setattr(m, a, b)
    bpy.ops.object.modifier_apply(modifier=m.name)
def fuse(objs, voxel, smooth=6, name='body'):
    o = join(objs, name); mod(o, 'REMESH', mode='VOXEL', voxel_size=voxel)
    if smooth: mod(o, 'SMOOTH', iterations=smooth, factor=.5)
    return o
def verts(o): v = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', v); return v.reshape(-1, 3)
def norms(o): o.data.update(); v = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('normal', v); return v.reshape(-1, 3)
def setverts(o, v): o.data.vertices.foreach_set('co', np.asarray(v).ravel()); o.data.update()
def paint(o, rgb, glow=None):                   # sRGB colours per vertex, and a glow colour
    n = len(o.data.vertices)
    for nm, c in (('Col', rgb), ('Glow', np.zeros(3) if glow is None else glow)):
        a = o.data.color_attributes.get(nm) or o.data.color_attributes.new(nm, 'FLOAT_COLOR', 'POINT')
        c = np.broadcast_to(lin(np.clip(c, 0, 1)), (n, 3)); a.data.foreach_set('color', np.concatenate([c, np.ones((n, 1))], 1).astype(np.float32).ravel())
    return o

# ------------------------------------------------------------------ the creatures: (body high mesh, extra parts, bones, clips)
# bones: name -> (parent, head, tail, reach)   parts carry a fixed bone in o['bone']
def tag(o, bone): o['bone'] = bone; return o
def little_cap(at, h, r, lean, c1, c2, bone):
    at = np.array(at, float); top = at + np.array([lean[0], lean[1], 1]) * h
    st = limb([at, at + (top - at) * .5 + np.array([lean[1], lean[0], 0]) * .02, top], [r * .26, r * .2, r * .2], 8, 3); paint(st, col('cbbd98') * .8)
    V, F, seg = [], [], 14; prof = [(0, .62), (.35, .57), (.68, .4), (.92, .14), (1, -.04), (.9, -.07), (.45, .06), (.16, .08)]
    for x, z in prof:
        for s in range(seg): a = s / seg * 6.2832; V.append((x * r * math.cos(a), x * r * math.sin(a), z * r))
    for i in range(len(prof) - 1):
        for s in range(seg): a, b = i * seg + s, i * seg + (s + 1) % seg; F.append((a, a + seg, b + seg, b))
    cp = mesh_obj('cap', V, F); cp.matrix_world = Matrix.Translation(Vector(top)) @ Vector((0, 0, 1)).rotation_difference(Vector((lean[0], lean[1], 1))).to_matrix().to_4x4()
    v = verts(cp); d, _ = cells(v / r * 2.1 + 3); c = mix(col(c2), col(c1), ss(-.05, .5, v[:, 2] / r)); c = mix(c, col('e6dcc0'), ss(.27, .19, d) * (v[:, 2] > .1 * r) * .9); paint(cp, c)
    return [tag(st, bone), tag(cp, bone)]

def gel_body(shape, voxel=.011, smooth=8):
    return fuse(shape, voxel, smooth)

def make_slime():
    H = 1.0
    b = gel_body([ball((0, .02, .36), (.52, .5, .47)), ball((0, .05, .6), (.36, .36, .33)), ball((0, 0, .12), (.66, .64, .15)), ball((.42, -.3, .11), (.24, .22, .13)), ball((-.45, -.22, .1), (.22, .24, .12)), ball((-.3, .42, .1), (.27, .22, .13)), ball((.34, .4, .1), (.22, .25, .12)), ball((0, -.36, .3), (.33, .2, .22))])
    v, n = verts(b), norms(b); p = v.copy()
    drip = np.sin(np.arctan2(v[:, 0], v[:, 1]) * 9 + fbm(v * 3) * 7) * ss(.5, .12, v[:, 2]) * ss(0, .1, v[:, 2]); low = fbm(v * 4 + 2)
    moss = ss(.46, .66, v[:, 2] + (fbm(v * 7) - .5) * .42 + .1 * v[:, 1] - .16 * ss(-.2, -.45, v[:, 1])) * ss(-.1, .4, n[:, 2])
    tuft = fbm(v * 30, 3); mouth = np.exp(-((v[:, 2] - (.285 - .85 * v[:, 0] ** 2 + .012 * np.sin(v[:, 0] * 40))) / .02) ** 2) * ss(.25, .2, np.abs(v[:, 0])) * (v[:, 1] < -.2)
    brow = sum(np.exp(-(((v[:, 0] - s * .185) / .1) ** 2 + ((v[:, 2] - .455 - .28 * np.abs(v[:, 0])) / .036) ** 2)) for s in (-1, 1)) * (v[:, 1] < -.2)
    d = .022 * drip + .03 * (low - .5) + moss * (.03 + .06 * (tuft - .3)) - .045 * mouth + .06 * brow
    v = v + n * d[:, None]; v[:, 2] = np.maximum(v[:, 2], 0); setverts(b, v)
    r = np.linalg.norm(p[:, :2], axis=1); depth = fbm(p * 5 + 9)
    c = mix(col('23392a'), col('5f7d42'), ss(.05, .62, p[:, 2] + (depth - .5) * .35)); c = mix(c, col('a3b26a'), ss(.5, .74, r + (depth - .5) * .12) * ss(.2, .03, p[:, 2]) * .75)
    vein = np.abs(fbm(p * 6 + 4) - .5); c = mix(c, col('b4bf78'), ss(.03, .0, vein) * .35 * (1 - moss))
    dd, ii = cells(p * 8.5); bub = ss(.22, .16, dd) * (ii > .62); c = mix(c, col('ccd59a'), bub * .5 * (1 - moss)); c = mix(c, col('16351f'), ss(.3, .2, dd) * (ii < .2) * .7 * (1 - moss))   # bubbles, grit inside
    mc = mix(col('2c3d17'), col('7f8f35'), ss(.25, .75, tuft)); mc = mix(mc, col('a9a548'), ss(.62, .8, fbm(p * 11 + 5)) * .6); c = mix(c, mc, ss(.25, .6, moss + (tuft - .5) * .3)); c = mix(c, col('0e2213'), mouth * .9)
    glow = col('5c8f2a')[None] * (ss(.1, .3, p[:, 2]) * ss(.5, .26, p[:, 2]) * ss(.35, .75, depth) * (1 - moss) * .34)[:, None]
    paint(b, c, glow); parts = []
    for s in (-1, 1):
        e = ball((s * .175, -.458, .425), (.05, .042, .05), seg=16); apply(e); w = verts(e); paint(e, mix(col('0b0f0a'), col('d9b545'), ss(.036, .044, np.hypot(w[:, 0] - s * .175, (w[:, 2] - .425))) * .9)); parts.append(tag(e, 'low'))
    parts += little_cap((.1, .12, .9), .15, .105, (.25, .1), '8f5136', '5e3222', 'top') + little_cap((-.12, .2, .87), .1, .07, (-.3, .3), 'b0603a', '71301f', 'top') + little_cap((.25, .24, .76), .09, .06, (.6, .4), '8f5136', '5e3222', 'top')
    for k in range(9):                                                                   # grass blades and a leaf stuck in the moss
        a = k * 2.3; q = np.array([.27 * math.cos(a) * (.4 + .6 * (k % 3) / 2), .1 + .24 * math.sin(a) * (.4 + .6 * (k % 2)), .84 - .1 * (k % 3) / 2]); tip = q + np.array([.1 * math.cos(a), .1 * math.sin(a), .13 + .03 * (k % 4)])
        g = limb([q, (q + tip) / 2 + np.array([0, 0, .035]), tip], [.013, .011, .002], 5, 3); paint(g, col('7f9a3c') if k % 3 else col('a88f45')); parts.append(tag(g, 'top'))
    bones = {'root': (None, (0, 0, 0), (0, 0, .1), .0), 'low': ('root', (0, 0, .05), (0, 0, .4), .42), 'top': ('low', (0, .03, .5), (0, .05, .95), .34), 'skirt': ('root', (0, 0, .02), (0, .3, .02), .55)}
    def wt(p):
        z = p[:, 2]; t = ss(.36, .7, z); s = ss(.2, .03, z) * ss(.35, .6, np.linalg.norm(p[:, :2], axis=1)); return {'low': (1 - t) * (1 - s), 'top': t * (1 - s), 'skirt': s}
    return b, parts, bones, wt, gel_clips(.12), 'Meadow slime', 6000

def gel_clips(k):
    S, P2 = math.sin, 2 * math.pi
    def idle(t):
        a = S(t * P2); return {'low': dict(s=(1 + .03 * a, 1 + .03 * a, 1 - .045 * a)), 'top': dict(r=(.05 * S(t * P2 + 1), .06 * S(t * P2), 0), s=(1 - .02 * a, 1 - .02 * a, 1 + .03 * a)), 'skirt': dict(s=(1 + .035 * S(t * P2 - .6),) * 2 + (1,))}
    def jog(t):                                                                          # gathers, throws itself forward, splats
        a = t * P2; up = max(0, S(a - .9)); q = S(a); return {'root': dict(l=(0, 0, .2 * up)), 'low': dict(s=(1 - .16 * up + .15 * max(0, -q),) * 2 + (1 + .27 * up - .25 * max(0, -q),), r=(.24 * S(a - 1.7), 0, 0)), 'top': dict(r=(.42 * S(a - 2.5), 0, 0), l=(0, -.05 * S(a - 2.2), 0)), 'skirt': dict(s=(1 - .2 * up + .15 * max(0, -q),) * 2 + (1,))}
    def attack(t):
        w = ease(t, [(0, 0), (.38, 1), (.52, -1), (.68, -.75), (1, 0)]); j = ease(t, [(0, 0), (.4, 0), (.47, 1), (.55, 0), (1, 0)]); f = ease(t, [(0, 0), (.36, -.12), (.54, .55), (.7, .5), (1, 0)])
        return {'root': dict(l=(0, -f, .3 * j)), 'low': dict(s=(1 - .2 * w,) * 2 + (1 + .42 * w * (1 if w > 0 else .8),), r=(-.3 * w, 0, 0)), 'top': dict(r=(-.62 * w, 0, 0), s=(1 - .12 * w,) * 2 + (1 + .2 * w,)), 'skirt': dict(s=(1 - .22 * w,) * 2 + (1,))}
    def hit(t):
        w = math.exp(-t * 4) * S(t * 15); return {'low': dict(r=(-.42 * w, 0, .2 * w), s=(1 + .16 * w,) * 2 + (1 - .24 * w,)), 'top': dict(r=(-.7 * w, .2 * w, 0)), 'skirt': dict(s=(1 + .12 * w,) * 2 + (1,))}
    def death(t):
        d = ease(t, [(0, 0), (.16, -.14), (.62, .92), (1, 1)]); return {'low': dict(s=(1 + .42 * d,) * 2 + (1 - .86 * d,)), 'top': dict(s=(1 + .15 * d,) * 2 + (1 - .5 * d,), r=(.3 * d, .35 * d, 0)), 'skirt': dict(s=(1 + .5 * d,) * 2 + (1,))}
    return {'Idle_Loop': (2.2, idle), 'Jog_Fwd_Loop': (.8, jog), 'Sword_Attack': (1.1, attack), 'Hit_Chest': (.55, hit), 'Death01': (1.1, death)}
def ease(t, k):
    for (a, x), (b, y) in zip(k, k[1:]):
        if t <= b: u = (t - a) / (b - a); return x + (y - x) * u * u * (3 - 2 * u)
    return k[-1][1]

def make_ooze():
    bub = [((.18, .16, .92), .2), ((-.2, .1, .86), .23), ((.02, -.08, 1.0), .17), ((.34, .2, .66), .17), ((-.4, .22, .6), .16), ((-.05, .34, .78), .2), ((.42, -.12, .5), .13), ((-.42, -.16, .47), .12), ((.13, .4, .5), .15), ((.0, .1, 1.13), .13)]
    b = gel_body([ball((0, .08, .4), (.48, .5, .48)), ball((0, .05, .7), (.34, .34, .3)), ball((0, .12, .1), (.58, .56, .13)), ball((0, -.34, .36), (.36, .22, .26)), limb([(.4, -.12, .5), (.62, -.34, .34), (.66, -.58, .1), (.62, -.72, .05)], [.17, .12, .1, .11]), limb([(-.4, -.1, .52), (-.64, -.3, .38), (-.7, -.54, .12), (-.66, -.7, .05)], [.17, .13, .1, .12])] + [ball(c, r) for c, r in bub], .012, 5)
    v, n = verts(b), norms(b); p = v.copy(); low = fbm(v * 4 + 6); ripple = np.sin(v[:, 2] * 30 + fbm(v * 3) * 12) * ss(.62, .3, v[:, 2])
    isb = np.zeros(len(v)); hi = np.zeros(len(v))
    for c, r in bub:
        q = v - np.array(c); dd = np.linalg.norm(q, axis=1); isb = np.maximum(isb, ss(r * 1.12, r * .98, dd) * ss(-.2, .3, q[:, 2] / r + .25)); hi = np.maximum(hi, ss(.35, .16, np.linalg.norm(q / r - np.array([-.35, -.5, .62]), axis=1)))
    face = v[:, 1] < -.2; mouth = np.exp(-((v[:, 2] - (.3 - 1.0 * v[:, 0] ** 2)) / .034) ** 2) * ss(.24, .18, np.abs(v[:, 0])) * face
    sock = sum(np.exp(-(((v[:, 0] - s * .17) / .07) ** 2 + ((v[:, 2] - .46) / .055) ** 2)) for s in (-1, 1)) * face
    v = v + n * (.012 * ripple * (1 - isb) + .05 * (low - .5) * (1 - isb) - .07 * mouth - .045 * sock)[:, None]; v[:, 2] = np.maximum(v[:, 2], 0); setverts(b, v)
    c = mix(col('33232f'), col('76505a'), ss(.1, .75, p[:, 2] + (low - .5) * .5)); c = mix(c, col('a98579'), ss(.52, .78, np.linalg.norm(p[:, :2], axis=1)) * .55 * ss(.2, .04, p[:, 2]))
    vein = np.abs(fbm(p * 5) - .5); c = mix(c, col('4c2634'), ss(.045, 0, vein) * .7); c = mix(c, mix(col('7a4a44'), col('cf9d72'), ss(-.5, .9, n[:, 2])), isb * (.42 + .4 * ss(.3, .7, fbm(p * 7 + 1)))); c = mix(c, col('f6e4d2'), hi * .45)
    dd, ii = cells(p * 9); c = mix(c, col('2a1330'), ss(.26, .16, dd) * (ii < .22) * .8 * (1 - isb)); c = mix(c, col('4d5a2e'), ss(.55, .72, fbm(p * 8 + 3)) * ss(.35, .1, p[:, 2]) * .75); c = mix(c, col('1c0b1f'), np.clip(mouth * 1.2 + sock * 1.1, 0, 1))
    glow = col('d8743a')[None] * (np.clip(isb * ss(.6, -.2, n[:, 2]) * .5 + ss(.55, .8, fbm(p * 4 + 2)) * .22, 0, 1))[:, None]
    paint(b, c, glow); parts = []
    for s in (-1, 1): e = ball((s * .17, -.475, .465), (.05, .04, .055), seg=16); apply(e); w = verts(e); k = mix(col('b5701c'), col('120a08'), ss(.02, .011, np.abs(w[:, 0] - s * .17))); paint(e, k, k * .5); parts.append(tag(e, 'low'))
    bones = {'root': (None, (0, 0, 0), (0, 0, .1), 0), 'low': ('root', (0, 0, .05), (0, 0, .5), 0), 'top': ('low', (0, .05, .6), (0, .08, 1.1), 0), 'skirt': ('root', (0, 0, .02), (0, .3, .02), 0), 'armL': ('low', (.4, -.12, .48), (.62, -.34, .34), 0), 'armL2': ('armL', (.62, -.34, .34), (.64, -.7, .06), 0), 'armR': ('low', (-.4, -.1, .5), (-.64, -.3, .38), 0), 'armR2': ('armR', (-.64, -.3, .38), (-.67, -.7, .06), 0)}
    def wt(p):
        z = p[:, 2]; t = ss(.45, .85, z); s = ss(.2, .03, z) * ss(.35, .6, np.linalg.norm(p[:, :2], axis=1)); W = {}; arm = np.zeros(len(p))
        for nm, sx in (('armL', 1), ('armR', -1)): a = ss(.42, .56, p[:, 0] * sx) * ss(.1, -.14, p[:, 1]) * ss(.02, .08, z + ss(-.45, -.55, p[:, 1])); f = ss(-.26, -.42, p[:, 1]); W[nm] = a * (1 - f); W[nm + '2'] = a * f; arm += a
        k = 1 - arm; W.update({'low': (1 - t) * (1 - s) * k, 'top': t * (1 - s) * k, 'skirt': s * k}); return W
    base = gel_clips(.1); S, P2 = math.sin, 2 * math.pi
    def add(fn, arms):
        def g(t): d = dict(fn(t)); d.update(arms(t)); return d
        return g
    A = {'Idle_Loop': lambda t: {'armL': dict(r=(.1 * S(t * P2), 0, .08 * S(t * P2 + 1))), 'armR': dict(r=(.1 * S(t * P2 + 2), 0, -.08 * S(t * P2)))},
         'Jog_Fwd_Loop': lambda t: {'armL': dict(r=(-.55 * S(t * P2 - .8), 0, 0)), 'armR': dict(r=(-.55 * S(t * P2 - .8), 0, 0)), 'armL2': dict(r=(-.4 * S(t * P2 - .2), 0, 0)), 'armR2': dict(r=(-.4 * S(t * P2 - .2), 0, 0))},
         'Sword_Attack': lambda t: {n: dict(r=(q * ease(t, [(0, 0), (.38, -1.0), (.52, .3), (.7, .3), (1, 0)]), 0, 0)) for n, q in (('armL', 1), ('armR', 1), ('armL2', .55), ('armR2', .55))},
         'Hit_Chest': lambda t: {n: dict(r=(-.6 * math.exp(-t * 4) * S(t * 15), 0, 0)) for n in ('armL', 'armR')}, 'Death01': lambda t: {n: dict(r=(.35 * min(1, t * 1.8), 0, 0)) for n in ('armL', 'armR')}}
    return b, parts, bones, wt, {k: (d, add(f, A[k])) for k, (d, f) in base.items()}, 'Pond ooze', 6200

def make_toad():
    sh = [ball((0, .12, .42), (.36, .44, .31), (.22, 0, 0)), ball((0, -.1, .4), (.37, .32, .26)), ball((0, -.36, .5), (.33, .25, .185), (-.05, 0, 0)), ball((0, -.45, .42), (.3, .2, .12)), ball((0, -.26, .3), (.27, .24, .17)), ball((0, .46, .38), (.16, .15, .13))]
    for s in (-1, 1):
        sh += [ball((s * .185, -.37, .665), (.098, .105, .098)), ball((s * .27, -.08, .62), (.085, .17, .06), (.1, s * .5, s * .15))]
        sh += [limb([(s * .27, -.18, .36), (s * .44, -.16, .27), (s * .43, -.34, .08)], [.115, .085, .06]), limb([(s * .24, .24, .4), (s * .5, .0, .4), (s * .52, -.05, .33)], [.2, .165, .11]), limb([(s * .5, -.03, .33), (s * .44, .36, .15), (s * .46, .4, .08)], [.115, .085, .062]), limb([(s * .46, .4, .07), (s * .52, .12, .045)], [.066, .05])]
        for a in (-.55, -.1, .4): sh.append(limb([(s * .43, -.34, .05), (s * (.43 + .17 * math.sin(a + .15)), -.34 - .17 * math.cos(a), .022)], [.042, .024], 8, 3))
        for a in (-.45, 0, .42, .8): sh.append(limb([(s * .52, .14, .04), (s * (.52 + .26 * math.sin(a)), .14 - .27 * math.cos(a), .02)], [.04, .022], 8, 3))
    b = fuse(sh, .0095, 5); v, n = verts(b), norms(b); p = v.copy(); back = ss(-.15, .45, n[:, 2]) * ss(.28, .42, v[:, 2]); limbs = ss(.36, .42, np.abs(v[:, 0]))
    d1, i1 = cells(v * 11); w1 = ss(.42, .08, d1) * (i1 > .45) * (.5 + i1 * .5); d2, i2 = cells(v * 24 + 4); w2 = ss(.45, .1, d2) * (i2 > .4)
    mouth = np.exp(-((v[:, 2] - (.445 + .55 * v[:, 0] ** 2)) / .0105) ** 2) * (v[:, 1] < -.22) * ss(-.12, -.3, v[:, 1]) * ss(.36, .3, np.abs(v[:, 0])); fold = np.sin(v[:, 2] * 85 + fbm(v * 5) * 9) * ss(.38, .3, v[:, 2]) * (1 - limbs)
    nost = sum(ss(.022, .008, np.linalg.norm(v - np.array([s * .07, -.6, .545]), axis=1)) for s in (-1, 1))
    v = v + n * (.034 * w1 * np.clip(back + .45 * limbs, 0, 1) + .011 * w2 * (.35 + .65 * back) + .004 * fold + .012 * (fbm(v * 9) - .5) - .026 * mouth - .02 * nost)[:, None]; v[:, 2] = np.maximum(v[:, 2], 0); setverts(b, v)
    m = fbm(p * 5 + 3); c = mix(col('5b5a2b'), col('8a7a41'), ss(.35, .65, m)); c = mix(c, col('343a1c'), ss(.52, .64, fbm(p * 6.5 + 11)) * .85); c = mix(c, col('b48b4a'), w1 * np.clip(back + .4 * limbs, 0, 1) * .75); c = mix(c, col('6b3a22'), ss(.2, .05, d1) * (i1 > .7) * back * .7)
    stripe = ss(.035, .012, np.abs(p[:, 0]) + .02 * (m - .5)) * back; c = mix(c, col('c3b06a'), stripe * .7); belly = ss(.1, -.5, n[:, 2]) * ss(.45, .3, p[:, 2]) ; c = mix(c, col('cdbd8b'), belly * .85); c = mix(c, col('8d8550'), belly * ss(.5, .7, fbm(p * 14)) * .6)
    bars = ss(.1, .4, np.sin(p[:, 1] * 26 + p[:, 2] * 16)) * limbs; c = mix(c, col('2f321a'), bars * .55); c = mix(c, col('241c10'), mouth * .9 + nost * .8); c = c * (.85 + .3 * fbm(p * 38, 2))[:, None]
    paint(b, c); parts = []
    for s in (-1, 1):
        e = ball((s * .222, -.405, .682), .08, seg=20); apply(e); w = verts(e); q = (w - np.array([s * .222, -.405, .682])) / .08; ax = np.array([s * .75, -.62, .2]); ax /= np.linalg.norm(ax); f = q @ ax; hz = np.abs(q[:, 2] - .16); side = np.linalg.norm(np.cross(q, ax), axis=1)
        k = mix(col('c98a22'), col('f0c95a'), ss(.3, .75, side)); k = mix(k, col('0a0806'), ss(.24, .17, hz * 1.5 + side * .24) * (f > .3)); k = mix(k, col('4a4324'), ss(.62, .45, f)); paint(e, k, k * .16); parts.append(tag(e, 'head'))
    B = {'root': (None, (0, 0, 0), (0, 0, .1), 0), 'body': ('root', (0, .3, .38), (0, 0, .42), .3), 'head': ('body', (0, -.16, .46), (0, -.55, .5), .24), 'throat': ('head', (0, -.3, .36), (0, -.42, .28), .13)}
    for s, k in ((1, 'L'), (-1, 'R')):
        B['fa' + k] = ('body', (s * .27, -.18, .36), (s * .44, -.16, .27), .1); B['fb' + k] = ('fa' + k, (s * .44, -.16, .27), (s * .43, -.34, .06), .075); B['fc' + k] = ('fb' + k, (s * .43, -.34, .05), (s * .43, -.5, .02), .07)
        B['ha' + k] = ('body', (s * .22, .24, .4), (s * .52, -.03, .38), .17); B['hb' + k] = ('ha' + k, (s * .52, -.03, .35), (s * .46, .4, .09), .09); B['hc' + k] = ('hb' + k, (s * .46, .4, .07), (s * .53, -.08, .03), .08)
    S, P2 = math.sin, 2 * math.pi
    def legs(e, f, g=0):                                                                 # e: hind legs pushed out behind, f: front legs reaching
        o = {}
        for s, k in ((1, 'L'), (-1, 'R')): o['ha' + k] = dict(r=(1.5 * e, 0, s * .75 * e)); o['hb' + k] = dict(r=(-2.0 * e, 0, 0)); o['hc' + k] = dict(r=(1.9 * e, 0, 0)); o['fa' + k] = dict(r=(-.9 * f, s * .2 * f, 0)); o['fb' + k] = dict(r=(-.8 * f + g, 0, 0))
        return o
    def idle(t): a = S(t * P2); q = max(0, S(t * P2 * 3)) ; return {'body': dict(r=(.02 * a, 0, 0), l=(0, 0, .008 * a)), 'throat': dict(s=(1 + .35 * q,) * 3, l=(0, -.02 * q, -.03 * q)), 'head': dict(r=(.04 * S(t * P2 + 1), 0, .05 * S(t * P2)))}
    def jog(t):
        e = ease(t, [(0, 0), (.16, 0), (.36, 1), (.6, .55), (.8, 0), (1, 0)]); f = ease(t, [(0, 0), (.2, -.4), (.45, .8), (.74, 1), (.86, 0), (1, 0)]); y = ease(t, [(0, 0), (.2, 0), (.5, 1), (.82, 0), (1, 0)]); q = ease(t, [(0, .6), (.14, 1), (.3, 0), (.8, 0), (.9, 1), (1, .6)]); tl = ease(t, [(0, 0), (.18, -.1), (.36, -.5), (.6, .02), (.8, .34), (.92, .06), (1, 0)])
        o = legs(e, f); o['root'] = dict(l=(0, 0, .5 * y - .05 * q), r=(tl, 0, 0)); o['head'] = dict(r=(-.5 * tl, 0, 0)); return o
    def attack(t):                                                                       # sits back, then snaps forward with an open throat
        w = ease(t, [(0, 0), (.36, 1), (.48, -1), (.66, -.8), (1, 0)]); f = ease(t, [(0, 0), (.36, .1), (.5, -.62), (.7, -.5), (1, 0)]); o = legs(max(0, -w) * .55, max(0, -w) * .8); o['root'] = dict(l=(0, f, .16 * max(0, -w) - .05 * max(0, w)), r=(-.34 * w, 0, 0)); o['head'] = dict(r=(-.45 * w, 0, 0)); o['throat'] = dict(s=(1 + .8 * max(0, w),) * 3, l=(0, -.03 * max(0, w), -.05 * max(0, w))); return o
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = legs(.15 * w, .3 * w); o['root'] = dict(l=(0, .1 * w, .05 * abs(w)), r=(-.35 * w, .15 * w, 0)); o['head'] = dict(r=(-.35 * w, 0, .3 * w)); return o
    def death(t):                                                                        # flops onto its back, legs loosen
        d = ease(t, [(0, 0), (.55, 1), (.7, .93), (.82, 1), (1, 1)]); o = legs(.45 * d, .7 * d); o['root'] = dict(l=(0, 0, .72 * d + .4 * S(min(1, t / .55) * math.pi)), r=(0, 3.0 * d, 0)); o['head'] = dict(r=(-.3 * d, 0, 0)); return o
    return b, parts, B, None, {'Idle_Loop': (2.4, idle), 'Jog_Fwd_Loop': (.72, jog), 'Sword_Attack': (1.0, attack), 'Hit_Chest': (.5, hit), 'Death01': (1.0, death)}, 'Bog toad', 6400

def make_wasp():
    segs = [((0, .2, .5), (.1, .09, .1)), ((0, .33, .5), (.17, .13, .17)), ((0, .48, .46), (.2, .13, .195)), ((0, .63, .39), (.185, .12, .175)), ((0, .755, .3), (.14, .1, .135)), ((0, .85, .21), (.085, .085, .09))]
    sh = [ball((0, -.03, .55), (.2, .23, .2)), ball((0, -.1, .62), (.16, .15, .13)), ball((0, -.36, .5), (.155, .12, .16), (.25, 0, 0)), ball((0, -.2, .53), (.08, .12, .08))] + [ball(c, r, (-.45, 0, 0)) for c, r in segs]
    sh += [limb([(0, .86, .2), (0, .95, .06), (0, .955, -.1)], [.05, .028, .005], 10, 6)]
    for s in (-1, 1): sh += [limb([(s * .06, -.43, .41), (s * .1, -.5, .33), (s * .03, -.53, .27)], [.045, .036, .012], 8), ball((s * .1, -.385, .545), (.075, .085, .115), (.2, 0, s * -.25))]
    b = fuse(sh, .0072, 2); parts, leg = [], []
    for s, k in ((1, 'L'), (-1, 'R')):
        for i, (y, a, l) in enumerate([(-.13, -.75, .9), (.0, .05, 1.), (.1, .75, 1.2)]):
            dx, dy = math.cos(a) * .3 * l, math.sin(a) * .3 * l; q = [(s * .11, y, .43), (s * (.13 + dx * .55), y + dy * .5, .47), (s * (.15 + dx * .95), y + dy * 1.0, .2), (s * (.13 + dx * 1.0), y + dy * 1.4, -.02)]
            o = limb(q, [.036, .034, .02, .009], 8, 5); vv = verts(o); z = fbm(vv * 20); paint(o, mix(mix(col('2a1a10'), col('8c5a1e'), ss(.42, .3, vv[:, 2])), col('1c120c'), ss(.5, .7, z) * .6)); parts.append(tag(o, 'leg%s%d' % (k, i)))
        o = limb([(s * .05, -.45, .62), (s * .12, -.58, .74), (s * .2, -.74, .72)], [.018, .014, .01], 7, 5); paint(o, col('3b2413')); parts.append(tag(o, 'head'))
    for x, y, z, l, tx, ty in [(0, -.12, .74, .16, 0, .5), (.1, -.05, .72, .14, .5, .5), (-.1, -.05, .72, .14, -.5, .5), (0, .05, .73, .17, 0, .8), (.13, .06, .66, .12, .9, .6), (-.13, .06, .66, .12, -.9, .6)]:
        a = np.array([x, y, z - .03]); u = np.array([tx, ty, .8]); u /= np.linalg.norm(u); o = limb([a, a + u * l * .55, a + u * l + np.array([0, .03, -.01])], [.034, .02, .002], 8, 4); vv = verts(o); paint(o, mix(col('4d5a24'), col('a2562c'), ss(z, z + .12, vv[:, 2]))); parts.append(tag(o, 'thorax'))      # bramble thorns on its back
    v, n = verts(b), norms(b); p = v.copy(); ab = ss(.2, .27, v[:, 1]); ax = v[:, 1] * .86 - v[:, 2] * .5; hair = fbm(v * 55, 2); ring = np.abs(np.sin((ax - .0) * 21.5))
    eye = sum(ss(1.06, .98, np.sqrt(((v[:, 0] - s * .115) / .075) ** 2 + ((v[:, 1] + .395) / .085) ** 2 + ((v[:, 2] - .55) / .11) ** 2)) for s in (-1, 1)); eye = np.clip(eye, 0, 1)
    th = (v[:, 1] > -.27) * (1 - ab); v = v + n * (-.011 * ss(.3, .05, ring) * ab + .02 * (hair - .4) * th * (1 - eye) + .005 * (fbm(v * 24) - .5))[:, None]; setverts(b, v)
    band = ss(.42, .56, np.sin(ax * 21.5 + 1.0) * .5 + .5 + (fbm(p * 14) - .5) * .28); c = mix(col('1d130d'), col('b8741d'), band * ab); c = mix(c, col('e0a93c'), band * ab * ss(.1, .8, n[:, 2]) * .5); c = mix(c, mix(col('3a2714'), col('8a6a34'), ss(.35, .7, hair)), th * .95)
    hd = ss(-.24, -.29, p[:, 1]); c = mix(c, mix(col('8f4f1c'), col('2a170d'), ss(.5, .66, fbm(p * 12))), hd); d1, _ = cells(p * 70); c = mix(c, mix(col('5a1a14'), col('a83a22'), ss(.45, .1, d1)), eye); c = mix(c, col('120b08'), ss(.88, .95, p[:, 1])); c = mix(c, col('140c08'), ss(.33, .27, p[:, 2]) * hd * .8)
    paint(b, c, col('d0401c')[None] * (eye * .22)[:, None])
    B = {'root': (None, (0, 0, .3), (0, 0, .4), 0), 'thorax': ('root', (0, .1, .55), (0, -.18, .56), .16), 'head': ('thorax', (0, -.24, .53), (0, -.5, .48), .13), 'ab1': ('thorax', (0, .2, .5), (0, .5, .46), .15), 'ab2': ('ab1', (0, .55, .42), (0, .95, .05), .14)}
    for s, k in ((1, 'L'), (-1, 'R')):
        for i, (y, a, l) in enumerate([(-.13, -.75, .9), (.0, .05, 1.), (.1, .75, 1.2)]): B['leg%s%d' % (k, i)] = ('thorax', (s * .11, y, .43), (s * .3, y + .1 * (i - 1), .4), 0)
        B['wing' + k] = ('thorax', (s * .1, -.04, .7), (s * .5, .05, .74), 0); B['wing2' + k] = ('thorax', (s * .1, .06, .68), (s * .4, .2, .7), 0)
    S, P2 = math.sin, 2 * math.pi
    def base(t, T, amp=1.):
        q = 1 if int(round(t * T * 30)) % 2 else -1; o = {}
        for s, k in ((1, 'L'), (-1, 'R')): o['wing' + k] = dict(r=(0, -s * (.28 + .62 * q * amp), s * .1 * q)); o['wing2' + k] = dict(r=(0, -s * (.2 + .5 * q * amp), 0))
        return o
    def dangle(o, x, w=0):
        for k, s in (('L', 1), ('R', -1)):
            for i in range(3): o['leg%s%d' % (k, i)] = dict(r=(x * (1 + .15 * i) + .06 * S(w + i * 1.4 + s), s * .12 * S(w + i), 0))
        return o
    def idle(t): o = dangle(base(t, 1.6), .12, t * P2); o['root'] = dict(l=(.03 * S(t * P2), 0, .06 * S(t * P2 * 2)), r=(0, .05 * S(t * P2), 0)); o['ab1'] = dict(r=(.1 * S(t * P2 + 1), 0, 0)); o['ab2'] = dict(r=(.16 * S(t * P2 + .4), 0, 0)); o['head'] = dict(r=(.08 * S(t * P2 * 2), 0, .1 * S(t * P2))); return o
    def jog(t): o = dangle(base(t, .8), .75, t * P2); o['root'] = dict(r=(.34, .07 * S(t * P2), 0), l=(0, 0, .05 * S(t * P2 * 2))); o['ab1'] = dict(r=(.12 + .08 * S(t * P2), 0, 0)); o['ab2'] = dict(r=(.1 * S(t * P2 - 1), 0, 0)); o['head'] = dict(r=(-.28, 0, 0)); return o
    def attack(t):                                                                       # curls the sting under itself and stabs
        w = ease(t, [(0, 0), (.34, 1), (.48, 1.25), (.56, 1.3), (.72, 1.0), (1, 0)]); f = ease(t, [(0, 0), (.34, .16), (.48, -.42), (.64, -.36), (1, 0)]); o = dangle(base(t, 1.), -.5 * w); o['root'] = dict(l=(0, f, .16 * w), r=(-.75 * w, 0, 0)); o['ab1'] = dict(r=(-.62 * w, 0, 0)); o['ab2'] = dict(r=(-.72 * w, 0, 0)); o['head'] = dict(r=(.5 * w, 0, 0)); return o
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = dangle(base(t, .5, .6), .5 * w); o['root'] = dict(l=(0, .14 * w, 0), r=(-.5 * w, .4 * w, 0)); o['ab1'] = dict(r=(.5 * w, 0, 0)); o['head'] = dict(r=(-.4 * w, 0, .3 * w)); return o
    def death(t): d = ease(t, [(0, 0), (.6, 1), (1, 1)]); o = dangle(base(t, 1.1, max(0, .8 - t * 1.4)), 1.1 * d); o['root'] = dict(l=(0, 0, -.12 * d), r=(.35 * S(min(1, t * 1.6) * math.pi), 2.7 * d, .5 * d)); o['ab1'] = dict(r=(-.5 * d, 0, 0)); o['ab2'] = dict(r=(-.6 * d, 0, 0)); return o
    return b, parts, B, None, {'Idle_Loop': (1.6, idle), 'Jog_Fwd_Loop': (.8, jog), 'Sword_Attack': (1.0, attack), 'Hit_Chest': (.5, hit), 'Death01': (1.1, death)}, 'Thornwing', 5600

def wings():                                     # two cambered pairs sharing one veined, see-through texture
    N = 256; y, x = np.mgrid[0:N, 0:N] / (N - 1.); y = 1 - y; q = np.stack([x.ravel() * 7, y.ravel() * 5, np.zeros(N * N)], 1); d, _ = cells(q, .8); d2 = np.abs(np.sin((y.ravel() - .5) * 13 * (1.2 - .5 * x.ravel()) + x.ravel() * 2))
    vein = np.clip(ss(.44, .6, d) * .8 + ss(.16, .02, d2) * .9 + ss(.07, .0, np.minimum(y.ravel(), 1 - y.ravel())), 0, 1); c = mix(col('c8a86a'), col('4a2c14'), vein); a = .3 + .62 * vein
    im = bpy.data.images.new('wing', N, N, alpha=True); im.pixels.foreach_set(np.concatenate([c, a[:, None]], 1).reshape(N, N, 4)[::-1].astype(np.float32).ravel()); im.pack()
    m = bpy.data.materials.new('Wing membrane'); m.use_nodes = True; nt = m.node_tree; bs = next(k for k in nt.nodes if k.type == 'BSDF_PRINCIPLED'); t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.links.new(t.outputs[0], bs.inputs['Base Color']); nt.links.new(t.outputs[1], bs.inputs['Alpha']); bs.inputs['Roughness'].default_value = .35; m.use_backface_culling = False
    try: m.surface_render_method = 'BLENDED'
    except Exception: pass
    out = []
    for s, k in ((1, 'L'), (-1, 'R')):
        for nm, at, L, W, sw in (('wing' + k, (s * .1, -.04, .71), .78, .25, .28), ('wing2' + k, (s * .1, .06, .68), .5, .19, .62)):
            V, F, U, nu, nv = [], [], [], 9, 4
            for i in range(nu + 1):
                u = i / nu; w = W * (math.sin(math.pi * min(1, u * .82 + .13)) ** .7)
                for j in range(nv + 1): t2 = j / nv; Y = (t2 - .32) * w; X = u * L; V.append((at[0] + s * (X * math.cos(sw) - Y * math.sin(sw) * .3), at[1] + X * math.sin(sw) + Y * math.cos(sw), at[2] + .07 * math.sin(u * 2.4) - .05 * (t2 - .4) ** 2 + .02 * u)); U.append((u, t2))
            for i in range(nu):
                for j in range(nv): a = i * (nv + 1) + j; F.append((a, a + 1, a + nv + 2, a + nv + 1) if s > 0 else (a, a + nv + 1, a + nv + 2, a + 1))
            o = mesh_obj(nm, V, F); uv = o.data.uv_layers.new(name='UVMap')
            for lp in o.data.loops: uv.data[lp.index].uv = U[lp.vertex_index]
            o.data.materials.append(m); g = o.vertex_groups.new(name=nm); g.add(range(len(V)), 1, 'REPLACE'); out.append(o)
    return out

# ------------------------------------------------------------------ Whisperwood
def scallop(u, w, c=1.3):                        # overlapping feathers or scales: u across (rows offset by half), w along, tips at whole w. gives (along from the tip, across -.5...5, id)
    k = np.floor(w); fx = u + .5 * (k % 2); fx = fx - np.floor(fx) - .5; tip = c * fx * fx * 2; ok = w - k >= tip
    k2 = k - 1; f2 = u + .5 * (k2 % 2); i2 = np.floor(f2); f2 = f2 - i2 - .5
    fy = np.where(ok, w - k - tip, w - k2 - c * f2 * f2 * 2); F = np.where(ok, fx, f2); kk = np.where(ok, k, k2); uu = np.floor(u + .5 * (kk % 2))
    return np.clip(fy, 0, 1.6), F, h3(np.stack([kk, uu, kk * 0 + 3], 1))
def eyeball(at, r, look, bone, iris, rim, slit=0, glow=.2):
    e = ball(at, r, seg=18); apply(e); q = (verts(e) - np.array(at)) / r; ax = np.array(look, float); ax /= np.linalg.norm(ax); f = q @ ax; up = np.array([0, 0, 1.]) - ax * ax[2]; up /= np.linalg.norm(up); a = q @ np.cross(ax, up); b = q @ up; side = np.hypot(a, b)
    k = mix(col(iris), col(rim), ss(.2, .8, side)); pup = ss(.3, .22, np.hypot(a * (3.6 if slit else 1), b * (.62 if slit else 1))) * (f > 0); k = mix(k, col('080605'), pup); k = mix(k, col('15110b'), ss(.5, .3, f)); paint(e, k, k * glow * (f > .3)[:, None]); return tag(e, bone)

def make_viper(queen=False):
    path = [(0, -.4, .86), (0, -.27, .77), (0, -.17, .56), (0, -.06, .32), (0, .14, .17), (0, .45, .14), (0, .9, .145), (0, 1.5, .14), (0, 2.1, .115), (0, 2.7, .075), (0, 3.15, .04), (0, 3.45, .018)]
    rad = [.085, .092, .105, .128, .148, .155, .16, .155, .125, .08, .04, .009]
    if queen: rad = [r * 1.12 for r in rad[:-1]] + [.012]
    sh = [limb(path, rad, 22, 9)]; hz = .87; W0 = 1.16 if queen else 1
    sh += [ball((0, -.56, hz), (.118 * W0, .19, .066)), ball((0, -.73, hz - .008), (.075 * W0, .105, .05)), ball((0, -.41, hz - .01), (.1, .1, .078))]
    for s in (-1, 1): sh += [ball((s * .088 * W0, -.46, hz - .012), (.075, .115, .062), (0, 0, s * .22)), limb([(s * .062, -.74, hz + .038), (s * .092 * W0, -.63, hz + .058), (s * .098 * W0, -.52, hz + .046)], [.018, .027, .018], 8, 4)]
    if queen:
        for s in (-1, 1): sh += [ball((s * .13, -.215, .66), (.165, .045, .2), (.22, 0, s * -.12)), ball((s * .09, -.1, .42), (.13, .06, .17), (.3, 0, 0))]
    b = fuse(sh, .0082, 4); v, n = verts(b), norms(b)
    P = np.array(path); D = []                    # arc length and angle around the body for every vertex
    for i in range(len(P) - 1):
        for k in range(12): D.append(P[i] + (P[i + 1] - P[i]) * k / 12)
    D = np.array(D + [P[-1]]); SL = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(D, axis=0), axis=1))]); TT = np.gradient(D, axis=0); TT /= np.linalg.norm(TT, axis=1)[:, None]
    def along(p):
        out = np.empty(len(p), int)
        for a in range(0, len(p), 20000): out[a:a + 20000] = np.argmin(((p[a:a + 20000, None] - D[None]) ** 2).sum(2), 1)
        return out
    j = along(v); s_ = SL[j] + np.einsum('ij,ij->i', v - D[j], TT[j]); U = np.stack([0 * j, -TT[j][:, 2], TT[j][:, 1]], 1); d = v - D[j]; ang = np.arctan2(d[:, 0], np.einsum('ij,ij->i', d, U)); aa = np.abs(ang)
    head = ss(-.4, -.46, v[:, 1]) * ss(.74, .78, v[:, 2]); body = 1 - head; p = v.copy(); m = fbm(p * 6); m2 = fbm(p * 17 + 9)
    fy, fx, fid = scallop(ang * 26 / 6.2832, s_ / .048); belly = ss(2.05, 2.3, aa) * body; plate = s_ / .062; pf = plate - np.floor(plate)
    keel = np.exp(-(fx / .1) ** 2) * ss(1.2, .1, fy); scale = (.0105 * np.exp(-fy * 2.4) + .004 * keel) * body * (1 - belly) * ss(3.4, 2.4, s_) + .006 * ss(.0, .2, pf) * ss(1, .5, pf) * belly
    hd, hi = cells(p * 26); mouth = np.exp(-((v[:, 2] - (hz - .03 + .02 * ss(-.7, -.46, v[:, 1]))) / .006) ** 2) * head * (n[:, 2] < .5)
    pit = sum(ss(.022, .008, np.linalg.norm(v - np.array([s * .078 * W0, -.735, hz + .004]), axis=1)) for s in (-1, 1)); nos = sum(ss(.014, .005, np.linalg.norm(v - np.array([s * .036, -.822, hz + .008]), axis=1)) for s in (-1, 1))
    setverts(b, v + n * (scale + head * (.005 * ss(.5, .1, hd) - .006 * mouth) - .016 * pit - .012 * nos)[:, None])
    tri = np.abs((s_ / (.42 if queen else .34)) % 1 * 2 - 1); edge = (.5 + .75 * tri) * (1 + .12 * (m - .5)) - aa; sad = ss(0, .07, edge) * body; line = np.exp(-(edge / .075) ** 2) * body
    side = ss(.16, .1, np.hypot((aa - 1.62) / 2.2, ((s_ / .17) % 1 - .5) * .3)) * body
    if queen: g1, g2, sd, ln, be, hdk = '1d2a22', '3e5236', '4a1f17', 'b99a52', '9a8a5c', '18211b'
    else: g1, g2, sd, ln, be, hdk = '4c4f2c', '7a7444', '2e2316', 'b8a468', 'cbbd90', '403f24'
    c = mix(col(g1), col(g2), ss(.3, .7, m)); c = mix(c, col(sd), sad * .95); c = mix(c, col(sd), side * .7); c = mix(c, col(ln), line * .85); c = mix(c, col(be), belly * .92); c = mix(c, col(sd), belly * ss(.6, .72, m2) * .5)
    c = c * (1 + (.26 * (fid - .5) + .2 * keel - .34 * np.exp(-fy * 9) + .1) * body * (1 - belly))[:, None]; c = c * (1 - .4 * belly * ss(.12, .0, pf))[:, None]
    hc = mix(col(g2), col(hdk), ss(.35, .62, fbm(p * 11 + 2))); arrow = ss(.02, 0, np.abs(np.abs(v[:, 0]) - (.012 + .36 * np.clip(v[:, 1] + .78, 0, 1))) - .012) * (n[:, 2] > .3); hc = mix(hc, col(ln), arrow * .8); band = ss(.03, .012, np.abs(v[:, 2] - (hz + .012 + .1 * (v[:, 1] + .6)))) * (np.abs(n[:, 0]) > .45) * (v[:, 1] > -.68); hc = mix(hc, col('14100a'), band * .85)
    hc = mix(hc, col(be), ss(hz - .025, hz - .045, v[:, 2])); hc = mix(hc, col('8f3b36'), ss(-.35, -.7, n[:, 2]) * ss(hz - .03, hz - .05, v[:, 2])); hc = hc * (.84 + .3 * hi)[:, None]; hc = mix(hc, col('120c08'), np.clip(mouth * .7 + pit + nos, 0, 1)); c = mix(c, hc, head)
    glow = None
    if queen:
        hood = ss(.13, .2, np.abs(v[:, 0])) * ss(.3, .4, v[:, 2]) * (v[:, 1] > -.4) * (v[:, 1] < .1); ey = sum(np.exp(-((np.hypot((np.abs(v[:, 0]) - .155) / .8, v[:, 2] - .68) - r) / .012) ** 2) for r in (.045, .078)) * (v[:, 1] > -.4) * (v[:, 1] < .1); c = mix(c, col('6e2b1c'), hood * .45); c = mix(c, col('d0b15f'), np.clip(ey, 0, 1) * .9); glow = col('6f8f2a')[None] * (np.clip(ey, 0, 1) * .18)[:, None]
    paint(b, c, glow); parts = []
    jw = fuse([ball((0, -.56, hz - .062), (.104 * W0, .19, .026)), ball((0, -.72, hz - .06), (.066 * W0, .1, .022))], .008, 3, 'jaw'); w = verts(jw); jn = norms(jw); jc = mix(mix(col(g2), col(be), ss(hz - .05, hz - .075, w[:, 2])), col('9a4038'), ss(.35, .75, jn[:, 2])); paint(jw, jc * (.85 + .3 * fbm(w * 30))[:, None]); parts.append(tag(jw, 'jaw'))
    L = 1.35 if queen else 1
    for s in (-1, 1):
        f = limb([(s * .048, -.755, hz - .03), (s * .05, -.765, hz - .03 - .06 * L), (s * .046, -.735, hz - .03 - .125 * L)], [.015, .011, .002], 8, 5); paint(f, col('e8dcc0')); parts.append(tag(f, 'fang'))
        parts.append(eyeball((s * .092 * W0, -.655, hz + .03), .029, (s * .85, -.5, .12), 'head', 'e8a626' if not queen else 'd9e04a', '8a4a12' if not queen else '7f9a1e', 1, .25 if not queen else .7))
    t = [limb([(0, -.7, hz - .045), (0, -.84, hz - .043)], [.009, .008], 6, 3)] + [limb([(0, -.835, hz - .043), (s * .014, -.89, hz - .04), (s * .034, -.94, hz - .03)], [.007, .005, .002], 6, 3) for s in (-1, 1)]; t = join(t, 'tongue'); paint(t, col('2a0f12')); parts.append(tag(t, 'tongue'))
    NB, y0, y1 = 10, .12, 3.42; st = (y1 - y0) / NB
    B = {'root': (None, (0, y0, .02), (0, y0, .14), 0), 'n0': ('root', (0, .08, .19), (0, -.09, .38), 0), 'n1': ('n0', (0, -.09, .38), (0, -.18, .6), 0), 'n2': ('n1', (0, -.18, .6), (0, -.34, .83), 0), 'head': ('n2', (0, -.38, .86), (0, -.8, .87), 0), 'jaw': ('head', (0, -.42, hz - .04), (0, -.8, hz - .06), 0), 'fang': ('head', (0, -.76, hz - .03), (0, -.76, hz - .15), 0), 'tongue': ('head', (0, -.7, hz - .045), (0, -.9, hz - .045), 0)}
    for i in range(NB): B['b%d' % i] = ('b%d' % (i - 1) if i else 'root', (0, y0 + st * i, .14 * (1 - i / NB) + .02), (0, y0 + st * (i + 1), .14 * (1 - (i + 1) / NB) + .02), 0)
    if queen:                                      # a crest of thorns down her neck and back
        for i in range(15):
            q = .1 + i * .2; k = int(np.argmin(np.abs(SL - q))); r = np.interp(q, SL[::12], rad); u = np.array([0, -TT[k][2], TT[k][1]]); l = .15 * (1 - i / 19) * (1.25 if i in (1, 2, 3) else 1); a = D[k] + u * (r - .02); o = limb([a, a + u * l * .55 + TT[k] * l * .28, a + u * l + TT[k] * l * .8], [.034 * (1 - i / 24), .02 * (1 - i / 24), .002], 8, 4); w = verts(o); tt = np.linalg.norm(w - a, axis=1) / (l * 1.2); paint(o, mix(col('3a2c1c'), col('c9ab6c'), ss(.3, 1, tt)))
            bone = 'n2' if q < .22 else 'n1' if q < .42 else 'n0' if q < .72 else 'b%d' % min(NB - 1, max(0, int((D[k][1] - y0) / st))); parts.append(tag(o, bone))
    NM = ['head', 'n2', 'n1', 'n0'] + ['b%d' % i for i in range(NB)]; CS = []
    for k in NM: a, e = np.array(B[k][1]), np.array(B[k][2]); c0 = (a + e) / 2; CS.append(0. if k == 'head' else SL[along(c0[None])[0]])
    CS[1] = max(CS[1], .1)
    def wt(q):
        s2 = SL[along(q)]; s2 = np.where((q[:, 1] < -.4) & (q[:, 2] > .74), 0, s2); W = {}
        for i, k in enumerate(NM):
            lo = CS[i - 1] if i else -1; hi_ = CS[i + 1] if i < len(NM) - 1 else 99; W[k] = np.where(s2 <= CS[i], 1 if i == 0 else np.clip((s2 - lo) / (CS[i] - lo + 1e-6), 0, 1), 1 if i == len(NM) - 1 else np.clip((hi_ - s2) / (hi_ - CS[i] + 1e-6), 0, 1))
        return W
    S, P2 = math.sin, 2 * math.pi
    def wave(o, ph, A, k=.78, drift=0):
        for i in range(NB): o['b%d' % i] = dict(r=(0, 0, (A * (.7 + .05 * i)) * S(ph - i * k) + drift))
        return o
    def neck(o, a, b_, c_, h, yaw=0): o['n0'] = dict(r=(a, 0, yaw * .4)); o['n1'] = dict(r=(b_, 0, yaw * .4)); o['n2'] = dict(r=(c_, 0, yaw * .3)); o['head'] = dict(r=(h, 0, -yaw * .9)); return o
    def mouth_(o, j, f=None, tg=0): o['jaw'] = dict(r=(j, 0, 0)); o['fang'] = dict(r=(1.4 * (1 - min(1, max(0, j * 1.7 if f is None else f))), 0, 0)); o['tongue'] = dict(s=(1, max(.06, tg), 1)); return o
    def idle(t):
        a = S(t * P2); f = max(0, S(t * P2 * 2 + .6)) ** 3 * (1 + .25 * S(t * P2 * 12)); o = wave({}, 1.1 + .1 * a, .74); neck(o, .05 * a, -.07 * a, .05 * S(t * P2 + 1), -.03 * a, .22 * S(t * P2 + .5)); return mouth_(o, .05 * f, 0, f)
    def jog(t): o = wave({}, t * P2, .62); o['root'] = dict(r=(0, 0, -.16 * S(t * P2 + 1.2)), l=(.05 * S(t * P2), 0, 0)); neck(o, .38, .2, -.12, -.46, .26 * S(t * P2 + .9)); return mouth_(o, 0, 0, 0)
    def attack(t):                                                                       # draws the neck back into an S, then the strike
        w = ease(t, [(0, 0), (.34, 1), (.45, 0), (1, 0)]); k = ease(t, [(0, 0), (.36, 0), (.47, 1), (.6, .92), (1, 0)]); o = wave({}, 1.1, .74 + .16 * w - .34 * k); o['root'] = dict(l=(0, .16 * w - .62 * k, 0))
        neck(o, -.62 * w + .7 * k, -.45 * w + .3 * k, .75 * w - .12 * k, .32 * w - 1.16 * k); return mouth_(o, .3 * w + 1.0 * k, .6 * w + k)
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = wave({}, 1.1 + .5 * w, .74); neck(o, -.5 * w, -.35 * w, -.2 * w, .3 * w, .6 * w); return mouth_(o, .5 * abs(w), .3)
    def death(t):
        d = ease(t, [(0, 0), (.2, -.12), (.62, 1), (.76, .95), (.88, 1), (1, 1)]); r = ease(t, [(0, 0), (.3, 0), (.75, 1), (1, 1)]); o = wave({}, 1.1 + 1.2 * r, .74 - .22 * r); neck(o, .82 * d, .34 * d, -.2 * d, -.9 * d, .5 * r); o['n0'] = dict(r=(.82 * d, 0, .3 * r)); o['head'] = dict(r=(-.9 * d, .7 * r, -.3 * r)); o['root'] = dict(l=(0, 0, -.02 * d)); return mouth_(o, .5 * r, .5 * r, .8 * r)
    return b, parts, B, wt, {'Idle_Loop': (3.2, idle), 'Jog_Fwd_Loop': (.9, jog), 'Sword_Attack': (1.0, attack), 'Hit_Chest': (.5, hit), 'Death01': (1.3, death)}, 'Matriarch' if queen else 'Moss viper', 9800 if queen else 7400
def make_matriarch(): return make_viper(True)

def make_spider():
    sh = [ball((0, -.12, .44), (.2, .25, .12)), ball((0, -.33, .46), (.135, .13, .105)), ball((0, -.05, .5), (.13, .15, .09)), ball((0, .14, .45), (.06, .1, .06)), ball((0, .46, .53), (.29, .36, .27), (-.18, 0, 0)), ball((0, .34, .55), (.23, .24, .22)), ball((0, .82, .42), (.07, .07, .06))]
    for s in (-1, 1): sh.append(ball((s * .16, .44, .72), (.07, .08, .05)))              # shoulder humps, like an angular orb-weaver
    b = fuse(sh, .0088, 4); v, n = verts(b), norms(b); p = v.copy(); ab = ss(.12, .2, v[:, 1]); st = p * np.array([60, 22, 60.]); fur = fbm(st, 2); m = fbm(p * 7 + 5); lump = fbm(p * 13)
    rad_ = np.abs(np.sin(np.arctan2(p[:, 0], -(p[:, 1] + .12)) * 4)) ; groove = ss(.18, .02, rad_) * (1 - ab) * ss(-.27, -.2, v[:, 1]) * (n[:, 2] > .2)
    setverts(b, v + n * (.017 * (fur - .5) + .014 * (lump - .5) * ab - .012 * groove)[:, None])
    c = mix(col('2f2419'), col('6e573a'), ss(.32, .7, fur * .6 + m * .4)); yy = (p[:, 1] - .16) / .62; leaf = (.155 * np.sin(np.clip(yy, 0, 1) * math.pi) ** .6) * (1 + .3 * np.sin(yy * 26)); inside = ss(.012, -.012, np.abs(p[:, 0]) - leaf) * ab * (n[:, 2] > -.1); rim = np.exp(-((np.abs(p[:, 0]) - leaf) / .013) ** 2) * ab * (n[:, 2] > 0) * (yy > 0) * (yy < 1)
    c = mix(c, mix(col('54603a'), col('8c8a5a'), fur), inside * .85); c = mix(c, col('d8c794'), rim * .8); mid = ss(.02, .008, np.abs(p[:, 0]) - .012 * (1 + np.sin(yy * 40))) * ab * inside; c = mix(c, col('2a2015'), mid * .7); c = mix(c, col('6d7b45'), ss(.56, .7, fbm(p * 9 + 20)) * ab * (n[:, 2] > .1) * .55)
    c = mix(c, col('a08a5c'), ss(.05, .02, np.abs(p[:, 0])) * (1 - ab) * (n[:, 2] > .4) * .5); c = c * (1 - .5 * groove)[:, None] * (.72 + .6 * fur)[:, None]; paint(b, c); parts = []
    LEG = [(-1.02, 1.22, -.24), (-.36, 1.0, -.16), (.3, .98, -.06), (.92, 1.28, .04)]; B = {'root': (None, (0, 0, .02), (0, 0, .4), 0), 'thorax': ('root', (0, .12, .45), (0, -.35, .46), .2), 'abdomen': ('thorax', (0, .13, .45), (0, .75, .52), .26)}
    for s, k in ((1, 'L'), (-1, 'R')):
        for i, (a, l, y) in enumerate(LEG):
            dx, dy = s * math.cos(a), math.sin(a); h = np.array([s * .13, y, .43]); at = lambda q, z: np.array([h[0] + dx * q * l, h[1] + dy * q * l, z])
            kn = at(.4, .84); an = at(.72, .4); ft = at(.92, .0); A = limb([h, at(.12, .5), at(.28, .72), kn], [.04, .058, .05, .037], 10, 5); C = limb([kn, at(.55, .7), an, at(.86, .13), ft], [.038, .037, .026, .018, .006], 9, 4)
            for o, bn in ((A, 'la%s%d' % (k, i)), (C, 'lb%s%d' % (k, i))):
                w = verts(o); q = np.hypot(w[:, 0] - h[0], w[:, 1] - h[1]) / l; ring = ss(.35, .75, np.sin(q * 34 + 1.2)); f = fbm(w * 45, 2); w2 = w + norms(o) * (.012 * (f - .5))[:, None]; setverts(o, w2); paint(o, mix(mix(col('35271a'), col('5d472e'), f), col('b39a66'), ring * .75) * (.7 + .6 * f)[:, None]); parts.append(tag(o, bn))
            for q in range(5):                                                           # stiff hairs along the shin
                u = .15 + q * .17; c0 = kn + (an - kn) * u; o = limb([c0, c0 + np.array([dx * .055, dy * .055, .06])], [.007, .001], 5, 2); paint(o, col('6e573a')); parts.append(tag(o, 'lb%s%d' % (k, i)))
            B['la%s%d' % (k, i)] = ('thorax', tuple(h), tuple(kn), 0); B['lb%s%d' % (k, i)] = ('la%s%d' % (k, i), tuple(kn), tuple(ft), 0)
        o = limb([(s * .055, -.42, .47), (s * .062, -.5, .39), (s * .056, -.5, .3)], [.05, .052, .036], 10, 5); w = verts(o); paint(o, mix(col('4a3320'), col('7b3a20'), ss(.45, .3, w[:, 2])) * (.75 + .5 * fbm(w * 50, 2))[:, None]); parts.append(tag(o, 'ch' + k)); o = limb([(s * .056, -.51, .31), (s * .045, -.535, .24), (s * .022, -.5, .19)], [.02, .014, .002], 8, 4); paint(o, col('140c08')); parts.append(tag(o, 'ch' + k)); B['ch' + k] = ('thorax', (s * .055, -.42, .47), (s * .055, -.5, .28), 0)
        o = limb([(s * .11, -.4, .42), (s * .19, -.55, .5), (s * .17, -.68, .34), (s * .14, -.7, .22)], [.026, .024, .022, .012], 8, 4); w = verts(o); paint(o, mix(col('5a432b'), col('a88f5d'), ss(.3, .7, np.sin(w[:, 2] * 40) * .5 + .5))); parts.append(tag(o, 'pp' + k)); B['pp' + k] = ('thorax', (s * .11, -.4, .42), (s * .17, -.66, .36), 0)
        for x, y, z, r in ((.043, -.452, .512, .03), (.097, -.42, .528, .021), (.056, -.4, .562, .021), (.11, -.35, .56, .016)): parts.append(eyeball((s * x, y, z), r, (s * x * 4, -1, .35), 'thorax', '2a0f08', 'c8641e', 0, .55))
    S, P2 = math.sin, 2 * math.pi
    def legs(o, f):
        for s, k in ((1, 'L'), (-1, 'R')):
            for i in range(4): sw, up, kn = f(s, i); o['la%s%d' % (k, i)] = dict(r=(0, -s * up, s * sw)); o['lb%s%d' % (k, i)] = dict(r=(0, -s * kn, 0))
        return o
    def face(o, c_, p_): 
        for s, k in ((1, 'L'), (-1, 'R')): o['ch' + k] = dict(r=(-c_, 0, s * .15 * c_)); o['pp' + k] = dict(r=(-p_, 0, 0))
        return o
    def idle(t): a = S(t * P2); o = legs({}, lambda s, i: (.02 * S(t * P2 + i), .035 * a, -.06 * a)); o['root'] = dict(l=(0, 0, .02 * a)); o['abdomen'] = dict(r=(.05 * S(t * P2 + 1), 0, 0)); tap = max(0, S(t * P2 * 3)) * (t > .5); return face(o, .08 * a, .25 * tap)
    def jog(t):
        def f(s, i):
            q = (t + (.5 if (i + (s > 0)) % 2 else 0) + i * .04) % 1; sw = ease(q, [(0, -1), (.6, 1), (1, -1)]) if q < .6 else 1 - 2 * ss(.6, 1, q); up = max(0, S((q - .6) / .4 * math.pi)) if q > .6 else 0; return float(.36 * sw), .32 * up, .18 * up
        o = legs({}, f); o['root'] = dict(l=(0, 0, .018 * S(t * P2 * 4)), r=(.04, .03 * S(t * P2 * 2), .04 * S(t * P2))); o['abdomen'] = dict(r=(.05 * S(t * P2 * 2), 0, -.07 * S(t * P2))); return face(o, 0, .15 * S(t * P2 * 2))
    def attack(t):                                                                       # rears with the front legs high, then drops on it
        w = ease(t, [(0, 0), (.34, 1), (.47, -.55), (.62, -.4), (1, 0)]); u = max(0, w); d = max(0, -w)
        o = legs({}, lambda s, i: ((-.3 * u + .2 * d, .75 * u - .1 * d, .55 * u) if i == 0 else (-.15 * u, .35 * u, .3 * u) if i == 1 else (.1 * u, -.22 * u, .1 * u))); o['root'] = dict(r=(-.42 * u + .22 * d, 0, 0), l=(0, .12 * u - .5 * d, .1 * u)); o['abdomen'] = dict(r=(.4 * u - .2 * d, 0, 0)); return face(o, .8 * u - .4 * d, .7 * u)
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = legs({}, lambda s, i: (.1 * w, .3 * abs(w), .2 * w)); o['root'] = dict(l=(0, .14 * w, -.06 * abs(w)), r=(-.25 * w, .2 * w, 0)); o['abdomen'] = dict(r=(.3 * w, 0, 0)); return face(o, .4 * abs(w), .4 * w)
    def death(t):                                                                        # tips over and the legs draw in
        d = ease(t, [(0, 0), (.5, 1), (.62, .95), (.74, 1), (1, 1)]); c_ = ease(t, [(0, 0), (.3, 0), (1, 1)]); o = legs({}, lambda s, i: (.12 * c_ * (1 if i > 1 else -1), .42 * c_, -1.25 * c_ - .08 * i * c_)); o['root'] = dict(r=(0, 2.95 * d, .3 * d), l=(0, 0, .86 * d + .3 * S(min(1, t / .5) * math.pi))); return face(o, .3 * c_, .5 * c_)
    return b, parts, B, None, {'Idle_Loop': (2.4, idle), 'Jog_Fwd_Loop': (.6, jog), 'Sword_Attack': (1.0, attack), 'Hit_Chest': (.5, hit), 'Death01': (1.2, death)}, 'Webspinner', 8200

def make_birb():
    sh = [ball((0, .05, .52), (.29, .33, .29), (-.25, 0, 0)), ball((0, -.1, .47), (.255, .22, .25)), ball((0, -.1, .72), (.2, .19, .2)), ball((0, -.17, .9), (.205, .19, .175)), ball((0, .34, .5), (.15, .19, .11), (.3, 0, 0))]
    for s in (-1, 1): sh += [ball((s * .14, .04, .31), (.105, .13, .14)), ball((s * .09, -.28, .9), (.11, .075, .11))]
    b = fuse(sh, .0085, 4); v, n = verts(b), norms(b); p = v.copy(); face = sum(ss(.15, .11, np.linalg.norm((v - np.array([s * .095, -.34, .905])) * np.array([1, .8, 1]), axis=1)) for s in (-1, 1)); face = np.clip(face, 0, 1)
    a = np.arctan2(p[:, 0], -p[:, 1]); R0 = np.hypot(p[:, 0], p[:, 1]); fy, fx, fid = scallop(a * 19 / 6.2832, p[:, 2] / .062); q = ss(.02, .09, R0) * (1 - face); barb = np.sin((fy + np.abs(fx) * 1.2) * 34); m = fbm(p * 6)
    ray = sum(ss(.16, .1, np.linalg.norm(v - np.array([s * .095, -.34, .905]), axis=1)) * np.sin(np.arctan2(v[:, 0] - s * .095, v[:, 2] - .905) * 22) * ((v[:, 0] * s) > 0) for s in (-1, 1))
    setverts(b, v + n * (q * (.017 * np.exp(-fy * 2.2) + .0018 * barb - .005 * np.exp(-(fx / .05) ** 2)) + .004 * ray * face + .008 * (fbm(p * 30, 2) - .5))[:, None])
    front = ss(-.02, -.14, p[:, 1]) * ss(.78, .7, p[:, 2]); back = mix(col('3f4a26'), col('6f7a3a'), ss(.3, .7, m * .6 + fid * .4)); chest = mix(col('8a7442'), col('b9a566'), fid); c = mix(back, chest, front); bar = ss(.1, .5, np.sin(fy * 11 + 1.6)); c = mix(c, col('2a2413'), bar * (.62 - .3 * front)); c = mix(c, col('c9bd7d'), ss(.16, .05, fy) * q * .5); c = c * (1 - .25 * np.exp(-(fx / .06) ** 2) * q)[:, None] * (.9 + .12 * barb * q)[:, None]
    disc = sum(np.exp(-((np.linalg.norm((v - np.array([s * .095, -.34, .905])) * np.array([1, .8, 1]), axis=1) - .135) / .014) ** 2) for s in (-1, 1)); fc = mix(col('b8a873'), col('7f7443'), ss(-.6, .8, ray)); c = mix(c, fc, face); c = mix(c, col('2c2413'), np.clip(disc, 0, 1) * ss(-.15, -.25, v[:, 1]) * .75); c = mix(c, col('57452a'), ss(.24, .17, p[:, 2]) * .6)
    paint(b, c); parts = []; B = {'root': (None, (0, 0, .02), (0, 0, .3), 0), 'body': ('root', (0, .25, .45), (0, -.05, .55), .32), 'head': ('body', (0, -.08, .74), (0, -.2, .96), .19), 'tail': ('body', (0, .32, .5), (0, .55, .5), .1), 'beak': ('head', (0, -.36, .84), (0, -.45, .82), 0)}
    def blade(at, d, l, w_, c1, c2, bone, up=(0, 0, 1), bend=0.):                        # one long feather
        at, d, up = np.array(at, float), np.array(d, float), np.array(up, float); d /= np.linalg.norm(d); sd = np.cross(d, up); sd /= np.linalg.norm(sd); up = np.cross(sd, d); V, F, N = [], [], 7
        for i in range(N + 1):
            t = i / N; hw = w_ * (math.sin(math.pi * min(1, .12 + t * .86)) ** .7); c0 = at + d * l * t + up * (bend * l * t * t)
            V += [tuple(c0 - sd * hw - up * hw * .25), tuple(c0 + up * .008), tuple(c0 + sd * hw - up * hw * .25), tuple(c0 - up * .008)]
        for i in range(N):
            for k in range(4): x, y = i * 4 + k, i * 4 + (k + 1) % 4; F.append((x, y, y + 4, x + 4))
        F += [(3, 2, 1, 0), (N * 4, N * 4 + 1, N * 4 + 2, N * 4 + 3)]; o = mesh_obj('blade', V, F); mod(o, 'SUBSURF', levels=1); w = verts(o); t = (w - at) @ d / l; ac = np.abs((w - at) @ sd) / w_; k = mix(col(c1), col(c2), ss(.2, 1, t)); k = mix(k, col('2a2413'), ss(.2, .6, np.sin(t * 16 + ac * 3)) * .5); paint(o, mix(k, col('cbbd86'), ss(.12, .02, ac) * .7)); return tag(o, bone)
    for i, x in enumerate((-.5, -.25, 0, .25, .5)): parts.append(blade((x * .16, .42, .5), (x * .8, 1, .16 - .25 * abs(x)), .34 - .1 * abs(x), .05, '4d5529', '7b7a3c', 'tail', bend=-.15))
    for i, (x, l) in enumerate(((0, .25), (.45, .2), (-.45, .2), (.9, .15), (-.9, .15))): parts.append(blade((x * .08, -.13 + abs(x) * .02, 1.045 - abs(x) * .02), (x * .5, .6, .85), l, .032, '5a6630', '9aa04e', 'head', up=(0, -1, .5), bend=-.5))
    ub = fuse([limb([(0, -.35, .885), (0, -.43, .87), (0, -.485, .82), (0, -.482, .765)], [.05, .043, .028, .006], 12, 6)], .006, 3, 'ub'); w = verts(ub); paint(ub, mix(col('8c7a55'), col('2b2318'), ss(-.4, -.5, w[:, 1])) * (.85 + .3 * fbm(w * 40))[:, None]); parts.append(tag(ub, 'head')); lb = limb([(0, -.35, .835), (0, -.42, .815), (0, -.45, .8)], [.034, .025, .008], 10, 4); paint(lb, col('5d5038')); parts.append(tag(lb, 'beak'))
    for s, k in ((1, 'L'), (-1, 'R')):
        parts.append(eyeball((s * .1, -.365, .915), .05, (s * .3, -1, .05), 'head', 'e0a63a', 'a4631a', 0, .14)); br = limb([(s * .035, -.415, .95), (s * .1, -.42, .975), (s * .175, -.355, .985)], [.012, .02, .008], 8, 4); paint(br, col('5a5a2e')); parts.append(tag(br, 'head'))
        wg = ball((s * .285, .07, .54), (.05, .25, .165), (-.35, 0, s * -.1)); apply(wg); mod(wg, 'SUBSURF', levels=1); w = verts(wg); f2, x2, i2 = scallop(w[:, 2] / .062, -w[:, 1] / .085 + 40); setverts(wg, w + norms(wg) * (.013 * np.exp(-f2 * 2))[:, None]); wc = mix(col('39431f'), col('6a7336'), i2); wc = mix(wc, col('2a2413'), ss(.1, .5, np.sin(f2 * 10 + 1)) * .55); paint(wg, mix(wc, col('c4b674'), ss(.16, .05, f2) * .6)); parts.append(tag(wg, 'wing' + k)); B['wing' + k] = ('body', (s * .24, -.1, .62), (s * .31, .3, .48), 0)
        for j, z in enumerate((.5, .45, .41)): parts.append(blade((s * .3, .16 - j * .03, z), (s * .12, 1, -.32), .27 - .03 * j, .045, '465024', '75783a', 'wing' + k, up=(s, 0, .2)))
        o = limb([(s * .15, .06, .24), (s * .155, .1, .15), (s * .16, .04, .04)], [.05, .032, .034], 10, 5); w = verts(o); paint(o, mix(col('6b5a38'), col('9a8556'), ss(.3, .7, np.sin(w[:, 2] * 150) * .5 + .5))); parts.append(tag(o, 'lb' + k))
        for a_, l in ((-.5, .17), (0, .2), (.5, .17), (3.14, .1)):
            d = np.array([math.sin(a_), -math.cos(a_), 0]); at = np.array([s * .16, .03, .03]); o = limb([at, at + d * l * .6 + np.array([0, 0, .008]), at + d * l - np.array([0, 0, .012])], [.03, .023, .012], 8, 4); w = verts(o); paint(o, mix(col('8a764b'), col('231a10'), ss(l * .8, l * .92, (w - at) @ d))); parts.append(tag(o, 'ft' + k))
        B['la' + k] = ('body', (s * .14, .04, .38), (s * .15, .06, .23), .1); B['lb' + k] = ('la' + k, (s * .15, .06, .23), (s * .16, .03, .04), 0); B['ft' + k] = ('lb' + k, (s * .16, .03, .04), (s * .16, -.15, .02), 0)
    S, P2 = math.sin, 2 * math.pi
    def leg(o, s, k, f, u=0): o['la' + k] = dict(r=(-f - .5 * u, 0, 0)); o['lb' + k] = dict(r=(.9 * u, 0, 0)); o['ft' + k] = dict(r=(f - .4 * u, 0, 0)); return o
    def wing(o, u, sw=0):
        for s, k in ((1, 'L'), (-1, 'R')): o['wing' + k] = dict(r=(sw, -s * u, s * .35 * u))
        return o
    def idle(t):
        a = S(t * P2 * 2); tl = ease(t, [(0, 0), (.2, 0), (.24, 1), (.46, 1), (.5, -.6), (.74, -.6), (.78, 0), (1, 0)]); o = wing({}, .03 + .03 * a); o['body'] = dict(r=(.025 * a, 0, 0), s=(1 + .015 * a, 1 + .015 * a, 1 + .01 * a)); o['head'] = dict(r=(-.05 * tl, .3 * tl, .42 * tl)); o['tail'] = dict(r=(.1 * a, 0, 0)); return o
    def jog(t):
        o = wing({}, .35 + .25 * abs(S(t * P2)), .1); y = abs(S(t * P2)); o['root'] = dict(l=(.03 * S(t * P2 + .5), 0, .07 * y), r=(.2, .1 * S(t * P2 + .5), 0)); o['head'] = dict(r=(-.24 + .1 * S(t * P2 * 2), 0, 0), l=(0, -.03 * S(t * P2 * 2), 0)); o['tail'] = dict(r=(-.2 + .15 * S(t * P2 * 2), 0, 0))
        for s, k in ((1, 'L'), (-1, 'R')): ph = t * P2 + (0 if s > 0 else math.pi); leg(o, s, k, .75 * S(ph) - .1, max(0, S(ph + 1.45)))
        return o
    def attack(t):                                                                       # winds back with the wings open, then a hard peck
        w = ease(t, [(0, 0), (.33, 1), (.46, -1), (.6, -.8), (1, 0)]); u, d = max(0, w), max(0, -w); o = wing({}, 1.15 * u + .7 * d, -.2 * u + .3 * d); o['root'] = dict(l=(0, .1 * u - .36 * d, .1 * u), r=(-.28 * u + .55 * d, 0, 0)); o['head'] = dict(r=(-.35 * u + .5 * d, 0, 0), l=(0, .03 * u - .08 * d, 0)); o['beak'] = dict(r=(.5 * u, 0, 0)); o['tail'] = dict(r=(-.4 * d + .2 * u, 0, 0))
        for s, k in ((1, 'L'), (-1, 'R')): leg(o, s, k, -.5 * d + .2 * u, .3 * u)
        return o
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = wing({}, .9 * abs(w)); o['root'] = dict(l=(0, .1 * w, .04 * abs(w)), r=(-.35 * w, .2 * w, 0)); o['head'] = dict(r=(-.3 * w, 0, .4 * w)); o['beak'] = dict(r=(.45 * abs(w), 0, 0)); return o
    def death(t):                                                                        # keels over onto its side, one wing loose
        d = ease(t, [(0, 0), (.55, 1), (.68, .92), (.8, 1), (1, 1)]); o = wing({}, .8 * S(min(1, t * 1.8) * math.pi) + .3 * d); o['root'] = dict(l=(.1 * d, 0, .25 * d + .18 * S(min(1, t / .5) * math.pi)), r=(-.15 * d, 1.62 * d, .2 * d)); o['head'] = dict(r=(.15 * d, .25 * d, .2 * d)); o['beak'] = dict(r=(.35 * d, 0, 0))
        for s, k in ((1, 'L'), (-1, 'R')): leg(o, s, k, .3 * d * s, .5 * d)
        return o
    return b, parts, B, None, {'Idle_Loop': (3.0, idle), 'Jog_Fwd_Loop': (.56, jog), 'Sword_Attack': (1.0, attack), 'Hit_Chest': (.5, hit), 'Death01': (1.1, death)}, 'Glade birbling', 7000

def recolour(o, dark, light, keep=.25, glow=None):   # a cousin of an existing creature: its paint remapped by brightness
    n = len(o.data.vertices); a = o.data.color_attributes['Col']; k = np.empty(n * 4, np.float32); a.data.foreach_get('color', k); c = np.clip(k.reshape(-1, 4)[:, :3], 0, 1) ** (1 / 2.2); L = c @ np.array([.3, .59, .11]); g = np.zeros(3)
    if 'Glow' in o.data.color_attributes: q = np.empty(n * 4, np.float32); o.data.color_attributes['Glow'].data.foreach_get('color', q); g = np.clip(q.reshape(-1, 4)[:, :3], 0, 1) ** (1 / 2.2); g = g if glow is None else col(glow)[None] * g.max(1, keepdims=True)
    return paint(o, mix(mix(col(dark), col(light), ss(.05, .62, L)), c, keep), g)
def plain(o, a, b, k=26): w = verts(o); return paint(o, mix(col(a), col(b), ss(.3, .7, fbm(w * k))))
def old_skull(at, r, rot=(0, 0, 0), jaw=True):   # a man's skull, r the radius of its dome
    sh = [ball((0, .012, .02), (.95, 1.18, 1.0)), ball((0, -.55, .1), (.85, .55, .72)), ball((0, -.78, -.72), (.6, .42, .5)), ball((0, -1.0, -1.05), (.44, .3, .24))] + [ball((s * .66, -.68, -.62), (.24, .32, .16)) for s in (1, -1)] + ([limb([(s * .74, -.1, -.85), (s * .7, -.25, -1.4), (0, -1.05, -1.6)], [.13, .17, .19], 10, 5) for s in (1, -1)] if jaw else [])
    o = fuse(sh, .06, 3); v, n = verts(o), norms(o); so = sum(np.exp(-(((v[:, 0] - s * .38) / .25) ** 2 + ((v[:, 2] + .45) / .23) ** 2)) for s in (1, -1)) * (v[:, 1] < -.4); no = np.exp(-(v[:, 0] / .12) ** 2 - ((v[:, 2] + .8) / .16) ** 2) * (v[:, 1] < -.6); te = ss(0, .5, np.sin(v[:, 0] * 34)) * ss(.16, .08, np.abs(v[:, 2] + 1.27)) * (v[:, 1] < -.7); setverts(o, v + n * (-.42 * so - .22 * no - .06 * te)[:, None])
    paint(o, mix(mix(col('7d6d4c'), col('d2c49e'), fbm(v * 4)), col('130d09'), np.clip(so * 1.3 + no + te * .6, 0, 1))); o.matrix_world = Matrix.LocRotScale(Vector(at), Euler(rot), Vector((r, r, r))); return o

def make_tar():                                  # the grave ooze: a grey-green gelatine that has eaten a crypt
    b, parts, bones, wt, clips, _, tris = make_ooze(); recolour(b, '141d1b', '7f9684', .1, '6fe0a8'); 
    for q in parts: recolour(q, '0e1a14', 'b9f0c8', .1, '8ff0b8')
    parts += [tag(old_skull((.2, -.2, .86), .115, (-.35, .3, .35)), 'top'), tag(old_skull((-.3, -.3, .52), .1, (.2, -.5, -.3), False), 'low'), tag(old_skull((-.02, .3, .98), .09, (-.6, .1, 2.6), False), 'top')]
    for a, c, r in (((.36, .0, .74), (.62, .02, 1.12), .024), ((-.12, .06, 1.02), (-.3, .1, 1.36), .022), ((-.42, .1, .5), (-.74, .14, .72), .024), ((.3, .36, .5), (.44, .62, .82), .022)):
        a, c = np.array(a), np.array(c); d = (c - a); o = fuse([limb([a, a + d * .5, c], [r, r * .8, r], 10, 4), ball(c + [r * .7, 0, 0], r * 1.35, seg=12), ball(c - [r * .7, 0, 0], r * 1.35, seg=12)], .007, 1); parts.append(tag(plain(o, '7d6d4c', 'cdbf98'), 'top' if a[2] > .7 else 'low'))
    for i in range(5): z = .3 + i * .075; o = limb([(.34 + .02 * i, -.3, z), (.5, -.36, z + .02), (.52, -.5, z + .01), (.4, -.6, z - .03)], [.015, .014, .012, .005], 8, 4); parts.append(tag(plain(o, '7d6d4c', 'cdbf98'), 'low'))      # half a ribcage
    parts.append(tag(plain(limb([(-.5, -.12, .34), (-.62, -.4, .62), (-.7, -.62, .86)], [.013, .02, .003], 8, 3), '4d3a2a', '8a8d90'), 'low'))                                    # and somebody's sword
    return b, parts, bones, wt, clips, 'Grave ooze', 8000

def not_gone(o):
    try: return bool(o.name)
    except ReferenceError: return False
def _armabee(queen):                             # an armoured desert wasp: the thornwing's cousin in plates
    b, parts, B, wt, clips, _, tris = make_wasp(); recolour(b, '1d1410' if not queen else '170f18', 'c08a4e' if not queen else 'b8683c', .18, 'e07a28'); [bpy.data.objects.remove(q) for q in parts if q['bone'] == 'thorax']; parts = [q for q in parts if not_gone(q)]
    for q in parts: recolour(q, '201611', 'a07444', .15)
    def plate(c, r, rot, bone, k): o = fuse([ball(c, r, rot, 24)], .011, 1); v, n = verts(o), norms(o); d = (v - np.array(c)); f = fbm(v * 30); e = np.abs(np.sin(d[:, 1] * 60)) ; setverts(o, v + n * (.004 * (f - .5) - .003 * (e < .25))[:, None]); paint(o, mix(mix(col('3a2718'), col('a9794a') if not queen else col('9c4d2e'), ss(.25, .8, f * .6 + .4 * ss(-.2, .8, n[:, 2]))), col('e0c48c'), ss(.65, .9, n[:, 2]) * f * .5)); parts.append(tag(o, bone))
    for i, (y, z, r) in enumerate(((-.14, .69, .17), (-.03, .71, .19), (.09, .68, .18))): plate((0, y, z), (r, .1, .075), (.25 - .3 * i, 0, 0), 'thorax', i)
    for i, (y, z, r) in enumerate(((.24, .6, .15), (.37, .61, .185), (.5, .575, .2), (.63, .5, .185), (.745, .4, .145))): plate((0, y, z), (r, .1, .07), (-.15 - .22 * i, 0, 0), 'ab1' if i < 3 else 'ab2', i)
    for s in (1, -1):
        parts.append(tag(plain(limb([(s * .06, -.4, .64), (s * .1, -.52, .78), (s * .08, -.66, .84)], [.032, .022, .003], 10, 4), '2a1c12', 'd0a868'), 'head'))
        for i in range(2 + queen): parts.append(tag(plain(limb([(s * (.14 + .02 * i), -.1 + .1 * i, .7), (s * (.24 + .04 * i), -.1 + .12 * i, .82 + .05 * queen)], [.026, .002], 8, 3), '2a1c12', 'd0a868'), 'thorax'))
    if queen:
        for i in range(5): a = (i - 2) * .42; parts.append(tag(plain(limb([(.1 * math.sin(a), -.36, .64), (.17 * math.sin(a), -.36, .76), (.21 * math.sin(a), -.38, .9 - .03 * abs(i - 2))], [.02, .015, .002], 8, 3), '5a3a18', 'f0cf7c'), 'head'))
        o = ball((0, .42, .3), (.23, .33, .2), (-.35, 0, 0)); o = fuse([o], .012, 2); v = verts(o); paint(o, mix(mix(col('5a2f1c'), col('d8925a'), ss(-.3, .8, np.sin(v[:, 1] * 38))), col('f2d0a0'), .15), col('e07a28') * .12); parts.append(tag(o, 'ab1'))
    return b, parts, B, None, clips, 'Dune armabee', 9000 if queen else 8000
def make_sandwasp(): return _armabee(False)
def make_sandqueen(): return _armabee(True)

def make_prickle():                              # a barrel cactus that bites
    b = fuse([ball((0, .02, .42), (.44, .43, .42)), ball((0, .02, .62), (.33, .32, .26))] + [limb([(.2 * math.sin(a), .02 - .2 * math.cos(a), .12), (.42 * math.sin(a), .02 - .42 * math.cos(a), .07), (.62 * math.sin(a + .2), .02 - .62 * math.cos(a + .2), .012)], [.09, .055, .012], 10, 4) for a in (.7, 1.9, 3.1, 4.3, 5.5)], .0095, 3)
    v, n = verts(b), norms(b); p = v.copy(); an = np.arctan2(p[:, 0], -(p[:, 1] - .02)); rib = np.cos(an * 17); up = ss(.1, .2, p[:, 2]); m = fbm(p * 7); f = (n[:, 1] < .0) & (p[:, 1] < 0); mz = p[:, 2] - .36 + .9 * (p[:, 0] ** 2) - .012 * np.abs(((p[:, 0] * 11) % 1) - .5) * 4; mouth = np.exp(-(mz / .042) ** 2) * ss(.29, .24, np.abs(p[:, 0])) * f; eye = sum(np.exp(-(((p[:, 0] - s * .15) / .062) ** 2 + ((p[:, 2] - .56 - .3 * (s * p[:, 0] - .15)) / .035) ** 2)) for s in (1, -1)) * f; calm = 1 - np.clip(mouth * 1.6 + eye * 1.6, 0, 1); brow = sum(np.exp(-(((p[:, 0] - s * .15) / .09) ** 2 + ((p[:, 2] - .625 - .4 * (s * p[:, 0] - .15)) / .024) ** 2)) for s in (1, -1)) * f
    setverts(b, v + n * (.026 * rib * up * calm + .016 * (m - .5) - .1 * mouth - .05 * eye + .035 * brow)[:, None]); c = mix(col('2b3a26'), col('76834e'), ss(-.9, .9, rib) * .72 + .28 * m); c = mix(c, col('b09a62'), ss(.6, .8, fbm(p * 5 + 20)) * .55); c = mix(c, mix(col('58452e'), col('8d7650'), fbm(p * 50, 2)), ss(.2, .08, p[:, 2])); c = mix(c, col('2a0f0c'), np.clip(mouth * 1.5 + eye * 1.2, 0, 1)); paint(b, c); parts = []
    for s in (1, -1): e = ball((s * .15, -.405 + .0, .562), .032, seg=12); paint(e, col('f0a030'), col('e87a18') * .7); parts.append(tag(e, 'low'))
    for i in range(12): x = -.21 + i * .038; y = -(.43 - .55 * x * x); z = .385 - .9 * x * x; o = limb([(x, y + .02, z + .025), (x, y - .025, z - .03)], [.0135, .001], 7, 2); parts.append(tag(plain(o, 'b09a68', 'efe2ba'), 'low')); o = limb([(x + .019, y + .02, z - .075), (x + .019, y - .02, z - .02)], [.012, .001], 7, 2); parts.append(tag(plain(o, 'b09a68', 'efe2ba'), 'low'))
    vv, nn = verts(b), norms(b); r_ = np.random.default_rng(3); cand = np.nonzero((rib > .85) & (calm > .92) & (p[:, 2] > .16))[0]; r_.shuffle(cand); took, G = [], {'low': ([], []), 'top': ([], [])}
    for i in cand:
        if len(took) >= 150: break
        if took and min(np.sum((vv[took] - vv[i]) ** 2, 1)) < .075 ** 2: continue
        took.append(i); V, F = G['top' if vv[i][2] > .6 else 'low']
        for k in range(3):
            d = nn[i] + r_.normal(0, .4, 3); d /= np.linalg.norm(d); a = np.cross(d, [.3, .5, .8]); a /= np.linalg.norm(a); e = np.cross(d, a); m0 = len(V); L = .07 + .06 * r_.random()
            for g in range(3): V.append(vv[i] + (a * math.cos(g * 2.094) + e * math.sin(g * 2.094)) * .006)
            V.append(vv[i] + d * L); F += [(m0, m0 + 1, m0 + 3), (m0 + 1, m0 + 2, m0 + 3), (m0 + 2, m0, m0 + 3)]
    for bn, (V, F) in G.items(): o = mesh_obj('spines', V, F); o['keep'] = 1; parts.append(tag(paint(o, col('e0d0a0')), bn))
    for i in range(9): a = i * .7; parts.append(tag(paint(limb([(0, .02, .87), (.08 * math.cos(a), .02 + .08 * math.sin(a), .94), (.16 * math.cos(a), .02 + .16 * math.sin(a), .95)], [.02, .036, .005], 8, 3), col('b8483c') if i % 2 else col('d07a5c')), 'top'))
    parts.append(tag(paint(ball((0, .02, .9), (.045, .045, .05), seg=12), col('d9b050')), 'top'))
    bones = {'root': (None, (0, 0, 0), (0, 0, .1), 0), 'low': ('root', (0, 0, .05), (0, 0, .45), 0), 'top': ('low', (0, .02, .55), (0, .02, .95), 0), 'skirt': ('root', (0, 0, .02), (0, .3, .02), 0)}
    def wt(p): z = p[:, 2]; t = ss(.45, .8, z); s = ss(.18, .04, z) * ss(.3, .5, np.linalg.norm(p[:, :2], axis=1)); return {'low': (1 - t) * (1 - s), 'top': t * (1 - s), 'skirt': s}
    return b, parts, bones, wt, gel_clips(.09), 'Prickleblob', 8500

def make_bat():
    sh = [ball((0, .02, .56), (.13, .12, .17)), ball((0, -.05, .64), (.12, .1, .11)), ball((0, -.12, .8), (.092, .095, .09)), ball((0, -.2, .775), (.05, .055, .045)), ball((0, -.23, .81), (.024, .016, .035)), limb([(0, .04, .42), (0, .08, .33), (0, .16, .26)], [.07, .03, .004], 10, 4)]
    for s in (1, -1): sh += [limb([(s * .05, -.09, .86), (s * .1, -.07, .97), (s * .125, -.03, 1.1), (s * .12, .0, 1.17)], [.036, .058, .036, .004], 12, 5), limb([(s * .055, .05, .44), (s * .1, .02, .34), (s * .09, -.02, .22)], [.036, .02, .013], 8, 4)]
    b = fuse(sh, .0062, 3); v, n = verts(b), norms(b); p = v.copy(); fur = fbm(p * np.array([60, 60, 24.]), 2); m = fbm(p * 8); ear = ss(.88, .93, p[:, 2]); inner = ear * ss(-.1, -.6, n[:, 1]); eye = sum(np.exp(-(((p[:, 0] - s * .045) / .02) ** 2 + ((p[:, 2] - .825) / .016) ** 2)) for s in (1, -1)) * (p[:, 1] < -.15); mouth = np.exp(-((p[:, 2] - .752 + 2 * p[:, 0] ** 2) / .008) ** 2) * ss(.05, .04, np.abs(p[:, 0])) * (p[:, 1] < -.17)
    setverts(b, v + n * (.02 * (fur - .45) * (1 - ear) - .026 * inner - .012 * eye - .014 * mouth)[:, None]); c = mix(col('1f1713'), col('6e5442'), ss(.25, .75, fur * .6 + m * .4)); c = mix(c, col('9c7c5e'), ss(.5, .2, p[:, 2]) * 0 + np.exp(-((p[:, 2] - .66) / .07) ** 2) * (n[:, 1] < -.2) * .45); c = mix(c, col('7a4a42'), inner * .8); c = mix(c, col('150d0b'), np.clip(eye + mouth, 0, 1) * .9); paint(b, c); parts = []
    for s, k in ((1, 'L'), (-1, 'R')):
        parts.append(tag(paint(ball((s * .044, -.198, .826), .0125, seg=10), col('f0b060'), col('d8702a') * .6), 'head')); parts.append(tag(plain(limb([(s * .018, -.235, .765), (s * .016, -.245, .725)], [.0075, .001], 6, 2), 'c8b88c', 'f2e8c8'), 'head'))
        P = lambda x, y, z: np.array([s * x, y, z]); sho, elb, wri = P(.09, -.02, .66), P(.31, .05, .6), P(.52, -.1, .74); tips = [P(1.12, -.1, .68), P(1.02, .22, .62), P(.8, .38, .6), P(.52, .4, .62)]; mid = [P(.86, -.17, .75), P(.8, .02, .7), P(.68, .12, .67), P(.52, .15, .68)]; hip = P(.08, .16, .42); body = P(.08, .06, .5)
        fing = [[wri, mid[i], tips[i]] for i in range(4)]
        def curve(q, t): a, m_, e = q; return (1 - t) ** 2 * a + 2 * t * (1 - t) * (2 * m_ - .5 * a - .5 * e) + t * t * e
        def panel(f0, f1, bn, sag=.07, cut=.24, nv=11, nu=11):
            V, F = [], []
            for i in range(nv):
                for q in range(nu): t, w = i / (nv - 1), q / (nu - 1); a, e = f0(t), f1(t); x = a + (e - a) * w; bow = math.sin(w * math.pi); x = x - (x - f0(0)) * bow * cut * t * t - np.array([0, 0, sag * bow * t]); V.append(x)
            for i in range(nv - 1):
                for q in range(nu - 1): a = i * nu + q; F.append((a, a + 1, a + nu + 1, a + nu))
            o = mesh_obj('web', V, F); mod(o, 'SOLIDIFY', thickness=.006, offset=0); w = verts(o); f = fbm(w * 12); ve = ss(.03, 0, np.abs(fbm(w * 9 + 5) - .5)); paint(o, mix(mix(col('33211d'), col('75493e'), f), col('1d1210'), ve * .7)); o['keep'] = 1; parts.append(tag(o, bn))
        for i in range(3): panel(lambda t, i=i: curve(fing[i], t), lambda t, i=i: curve(fing[i + 1], t), 'wing2' + k)
        panel(lambda t: curve(fing[3], t), lambda t: curve([elb if False else wri, P(.3, .1, .56), hip], t) if False else (1 - t) * wri + t * hip + np.array([0, .05 * math.sin(t * math.pi), 0]), 'wing' + k, .05, .3); 
        V = [sho, elb, wri, wri * .5 + hip * .5 + np.array([0, .05, 0]), hip, body]; o = mesh_obj('web', V, [(0, 1, 5), (1, 3, 5), (1, 2, 3), (3, 4, 5)]); mod(o, 'SUBSURF', subdivision_type='SIMPLE', levels=2); mod(o, 'SOLIDIFY', thickness=.006, offset=0); w = verts(o); paint(o, mix(col('33211d'), col('75493e'), fbm(w * 12))); o['keep'] = 1; parts.append(tag(o, 'wing' + k))
        parts.append(tag(plain(limb([sho, elb, wri], [.034, .024, .018], 10, 5), '2a1d17', '7a5c48'), 'wing' + k)); parts.append(tag(plain(limb([wri, wri + P(.02, -.07, .04), wri + P(.03, -.1, .0)], [.014, .01, .001], 7, 3), '2a1d17', 'd8c8a0'), 'wing' + k))
        for i in range(4): parts.append(tag(plain(limb([curve(fing[i], t) for t in (0, .33, .66, 1)], [.015, .011, .008, .003], 7, 3), '3a2620', '8a6450'), 'wing2' + k if i < 3 else 'wing' + k))
        for i in range(3): parts.append(tag(plain(limb([(s * .09, -.02, .22), (s * (.09 + .025 * (i - 1)), -.06, .18), (s * (.09 + .03 * (i - 1)), -.05, .13)], [.01, .008, .001], 6, 3), '2a1d17', 'c8b88c'), 'leg' + k))
    B = {'root': (None, (0, 0, .3), (0, 0, .4), 0), 'body': ('root', (0, .03, .5), (0, -.05, .7), .2), 'head': ('body', (0, -.08, .72), (0, -.2, .84), .11)}
    for s, k in ((1, 'L'), (-1, 'R')): B['wing' + k] = ('body', (s * .09, -.02, .66), (s * .3, .05, .6), 0); B['wing2' + k] = ('wing' + k, (s * .52, -.1, .74), (s * .8, -.05, .72), 0); B['leg' + k] = ('body', (s * .055, .05, .44), (s * .09, 0, .24), .06)
    S, P2 = math.sin, 2 * math.pi
    def flap(ph, a=1., base=.05): o = {}; w = S(ph); w2 = S(ph - .9); [o.update({'wing' + k: dict(r=(0, -s * (base + .62 * a * w), s * .12 * a * S(ph + 1.5))), 'wing2' + k: dict(r=(0, -s * (.05 + .5 * a * w2), s * .1 * a * w2))}) for s, k in ((1, 'L'), (-1, 'R'))]; return o
    def idle(t): ph = t * P2 * 4; o = flap(ph); o['root'] = dict(l=(.03 * S(t * P2), 0, -.055 * S(ph - .3) + .03 * S(t * P2)), r=(.06, 0, .08 * S(t * P2))); o['head'] = dict(r=(.1 * S(t * P2 * 2), 0, .2 * S(t * P2 + 1))); o['legL'] = dict(r=(.2 + .1 * S(ph), 0, 0)); o['legR'] = dict(r=(.2 + .1 * S(ph + .6), 0, 0)); return o
    def jog(t): ph = t * P2 * 2; o = flap(ph, 1.15); o['root'] = dict(r=(.55, 0, .1 * S(t * P2)), l=(0, 0, -.07 * S(ph - .3))); o['head'] = dict(r=(-.45, 0, 0)); o['legL'] = o['legR'] = dict(r=(.9, 0, 0)); return o
    def attack(t):                                                                       # throws its wings back, then drops on the throat
        w = ease(t, [(0, 0), (.36, 1), (.5, -1), (.66, -.7), (1, 0)]); u, d = max(0, w), max(0, -w); o = flap(t * P2 * 2, .3); 
        for s, k in ((1, 'L'), (-1, 'R')): o['wing' + k] = dict(r=(0, -s * (.95 * u - .75 * d), -s * .3 * u + s * .55 * d)); o['wing2' + k] = dict(r=(0, -s * (.3 * u - .6 * d), s * .3 * d)); o['leg' + k] = dict(r=(-1.0 * d + .3 * u, 0, 0))
        o['root'] = dict(l=(0, .16 * u - .55 * d, .2 * u - .1 * d), r=(-.5 * u + .4 * d, 0, 0)); o['head'] = dict(r=(-.2 * u - .3 * d, 0, 0), l=(0, -.05 * d, 0)); return o
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = flap(t * P2 * 2, .7); o['root'] = dict(l=(0, .16 * w, 0), r=(-.6 * w, .3 * w, .3 * w)); o['head'] = dict(r=(-.4 * w, 0, 0)); return o
    def death(t): d = ease(t, [(0, 0), (.55, 1), (.68, .95), (1, 1)]); o = flap(t * P2 * 3, max(0, 1 - 1.5 * t), .05 - .15 * d); o['root'] = dict(l=(0, 0, -.32 * d), r=(1.35 * d, .5 * S(min(1, t * 1.8) * math.pi), .9 * d)); o['head'] = dict(r=(-.3 * d, .2 * d, 0)); return o
    return b, parts, B, None, {'Idle_Loop': (2.0, idle), 'Jog_Fwd_Loop': (.9, jog), 'Sword_Attack': (1.0, attack), 'Hit_Chest': (.5, hit), 'Death01': (1.1, death)}, 'Crypt bat', 7600

def make_raptor():
    H = (0, .12, .8); sh = [ball((0, .06, .8), (.15, .24, .165), (.1, 0, 0)), ball((0, -.2, .81), (.135, .2, .15), (-.12, 0, 0)), limb([(0, -.28, .86), (0, -.42, .98), (0, -.52, 1.12), (0, -.6, 1.2)], [.12, .085, .07, .07], 16, 6), ball((0, -.65, 1.2), (.074, .1, .075)), limb([(0, -.68, 1.195), (0, -.82, 1.17), (0, -.98, 1.145)], [.066, .05, .032], 14, 5), limb([(0, .2, .82), (0, .5, .86), (0, .9, .84), (0, 1.3, .88), (0, 1.55, .93)], [.13, .085, .055, .03, .006], 14, 7)]
    for s in (1, -1): sh += [ball((s * .042, -.68, 1.25), (.022, .05, .018)), ball((s * .1, .1, .74), (.075, .13, .15), (.3, 0, 0))]
    b = fuse(sh, .0085, 3); parts = []; B = {'root': (None, (0, .12, .02), (0, .12, .3), 0), 'body': ('root', H, (0, -.15, .81), .2), 'chest': ('body', (0, -.12, .81), (0, -.34, .86), .16), 'neck': ('chest', (0, -.3, .88), (0, -.52, 1.12), .1), 'head': ('neck', (0, -.55, 1.16), (0, -.98, 1.15), .1), 'tail1': ('body', (0, .24, .82), (0, .6, .86), .12), 'tail2': ('tail1', (0, .62, .86), (0, 1.05, .85), .1), 'tail3': ('tail2', (0, 1.06, .85), (0, 1.5, .92), .1)}
    v, n = verts(b), norms(b); p = v.copy(); d, ii = cells(p * 30); d2, _ = cells(p * 52); m = fbm(p * 6); top = ss(-.1, .5, n[:, 2]); bel = ss(-.2, -.7, n[:, 2]); eye = sum(np.exp(-(((p[:, 1] + .7) / .022) ** 2 + ((p[:, 2] - 1.215) / .018) ** 2)) * (s * p[:, 0] > .02) for s in (1, -1)); mouth = np.exp(-((p[:, 2] - 1.148 - .12 * (p[:, 1] + .98) * .5) / .0065) ** 2) * ss(-.66, -.7, p[:, 1]); nos = sum(np.exp(-(((p[:, 1] + .95) / .012) ** 2 + ((p[:, 2] - 1.17) / .008) ** 2)) * (s * p[:, 0] > .01) for s in (1, -1))
    setverts(b, v + n * (.009 * (ss(.5, .15, d) - .5) + .004 * (ss(.5, .15, d2) - .5) - .016 * mouth - .012 * eye - .008 * nos)[:, None]); st = ss(.15, .5, np.sin(p[:, 1] * 24 + 4 * fbm(p * 5) + 3 * p[:, 2])) * top
    c = mix(col('6b4a2c'), col('b58d58'), ss(.2, .75, m * .6 + ii * .4)); c = mix(c, col('dcc698'), bel * .8); c = mix(c, col('33201a'), st * .82); c = mix(c, col('8f3d22'), ss(1.13, 1.22, p[:, 2]) * ss(-.52, -.6, p[:, 1]) * top * .8); c = mix(c, col('1a0f0b'), np.clip(mouth + eye + nos, 0, 1) * .9); c = c * (.72 + .38 * ss(.5, .15, d))[:, None]; paint(b, c)
    for s, k in ((1, 'L'), (-1, 'R')):
        e = ball((s * .063, -.7, 1.217), .017, seg=12); w = verts(apply(e)); paint(e, mix(col('140a06'), col('f0b838'), ss(.003, .006, np.abs(w[:, 1] + .7))), col('d88a1c') * .3); parts.append(tag(e, 'head'))
        A0, K, An, Ft = np.array([s * .13, .1, .76]), np.array([s * .155, -.1, .47]), np.array([s * .15, .2, .25]), np.array([s * .15, .1, .045]); th = limb([A0, (A0 + K) / 2 + [s * .012, .01, .02], K], [.115, .1, .058], 14, 6); shn = limb([K, (K + An) / 2 + [0, .02, .02], An], [.06, .056, .03], 12, 6); mt = limb([An, Ft], [.031, .032], 10, 5)
        for o, bn in ((th, 'th'), (shn, 'sh'), (mt, 'ft')):
            w = verts(o); dd, i2 = cells(w * 30); setverts(o, w + norms(o) * (.007 * (ss(.5, .15, dd) - .5))[:, None]); cc = mix(col('6b4a2c'), col('b58d58'), fbm(w * 6) * .6 + i2 * .4); cc = mix(cc, col('33201a'), ss(.2, .5, np.sin(w[:, 2] * 34 + 3 * fbm(w * 5))) * .7 * (bn != 'ft')); cc = mix(cc, col('4a3524'), (bn == 'ft') * .6); paint(o, cc * (.72 + .38 * ss(.5, .15, dd))[:, None]); parts.append(tag(o, bn + k))
        for i, x in enumerate((-.055, .0, .055)):
            tip = Ft + np.array([x * 1.1, -.17 + .03 * abs(i - 1), -.02]); parts.append(tag(plain(limb([Ft, (Ft + tip) / 2 + [0, 0, .018], tip], [.03, .023, .015], 9, 4), '4a3524', '8a6a44'), 'ft' + k)); big = (i == (0 if s > 0 else 2)); parts.append(tag(plain(limb([tip, tip + [0, -.035, .045 if big else .008], tip + [0, -.085, .015 if big else -.022]], [.016, .013, .001], 8, 3), '2a1c14', 'cbb88c'), 'ft' + k))
        a, e_, h = np.array([s * .1, -.3, .76]), np.array([s * .16, -.27, .6]), np.array([s * .13, -.44, .55]); parts.append(tag(plain(limb([a, e_], [.04, .026], 9, 4), '6b4a2c', 'b58d58'), 'ar' + k)); parts.append(tag(plain(limb([e_, h], [.026, .018], 9, 4), '4a3524', '9a7648'), 'ar' + k))
        for i in range(3): q = h + [s * (i - 1) * .018, -.02, 0]; parts.append(tag(plain(limb([h, q + [0, -.04, .0], q + [0, -.065, -.05]], [.013, .011, .001], 7, 3), '2a1c14', 'cbb88c'), 'ar' + k))
        for i in range(9): parts.append(tag(plain(limb([(s * (.044 - .0024 * i), -.76 - .023 * i, 1.158), (s * (.046 - .0024 * i), -.765 - .023 * i, 1.128)], [.0065, .001], 6, 2), 'd8c8a0', 'f4ecd0'), 'head'))
        B['th' + k] = ('body', tuple(A0), tuple(K), 0); B['sh' + k] = ('th' + k, tuple(K), tuple(An), 0); B['ft' + k] = ('sh' + k, tuple(An), tuple(Ft), 0); B['ar' + k] = ('chest', tuple(a), tuple(e_), 0)
    for i in range(30):                                                                  # quills from crown to tail
        t = i / 29; y = -.62 + t * 1.75; z = float(np.interp(y, [-.62, -.5, -.3, -.1, .2, .6, 1.15], [1.27, 1.18, 1.0, .95, .95, .935, .885])); L = .15 * (1 - t) ** .7 + .05; bn = 'head' if y < -.57 else 'neck' if y < -.33 else 'chest' if y < -.12 else 'body' if y < .25 else 'tail1' if y < .62 else 'tail2'
        for q in (-1, 1): parts.append(tag(plain(limb([(q * .012, y, z - .02), (q * .02, y + L * .5, z + L * .55), (q * .024, y + L * 1.05, z + L * .75)], [.0085, .007, .001], 5, 3), '3a1d14', 'b5562c'), bn))
    S, P2 = math.sin, 2 * math.pi
    def leg(o, k, sw, lift): o['th' + k] = dict(r=(sw - .75 * lift, 0, 0)); o['sh' + k] = dict(r=(1.05 * lift + .1 * max(0, sw), 0, 0)); o['ft' + k] = dict(r=(-sw * .55 - .55 * lift, 0, 0))
    def tail(o, a, b_, ph): 
        for i in (1, 2, 3): o['tail%d' % i] = dict(r=(b_, 0, a * S(ph - i * .7)))
        return o
    def idle(t): w = S(t * P2); o = tail({}, .13, .03 * w, t * P2); o['body'] = dict(r=(.02 * w, 0, 0), l=(0, 0, -.012 + .012 * w)); o['chest'] = dict(r=(.03 * w, 0, 0)); o['neck'] = dict(r=(.06 * S(t * P2 + .8), 0, .1 * S(t * P2))); o['head'] = dict(r=(.05 * S(t * P2 * 2), 0, .28 * ss(.2, .3, t) * ss(.7, .6, t) - .2 * ss(.75, .8, t) * ss(1, .95, t))); [leg(o, k, 0, 0) for k in 'LR']; o['arL'] = o['arR'] = dict(r=(.12 * w, 0, 0)); return o
    def jog(t):
        o = tail({}, .2, .06 * S(t * P2 * 2), t * P2); o['body'] = dict(l=(0, 0, .05 * abs(S(t * P2)) - .03), r=(.08 + .05 * S(t * P2 * 2), .05 * S(t * P2), 0)); o['neck'] = dict(r=(.12 - .1 * S(t * P2 * 2), 0, 0)); o['head'] = dict(r=(-.2 + .06 * S(t * P2 * 2), 0, 0)); o['arL'] = o['arR'] = dict(r=(-.5 + .2 * S(t * P2 * 2), 0, 0))
        for k, ph in (('L', 0), ('R', math.pi)): leg(o, k, .72 * S(t * P2 + ph), max(0, S(t * P2 + ph + 1.6)))
        return o
    def attack(t):                                                                       # coils back on its haunches, then lunges with the jaws
        w = ease(t, [(0, 0), (.34, 1), (.48, -1), (.64, -.8), (1, 0)]); u, d = max(0, w), max(0, -w); o = tail({}, .1, .25 * u - .15 * d, t * 6); o['root'] = dict(l=(0, .16 * u - .5 * d, 0)); o['body'] = dict(r=(-.22 * u + .22 * d, 0, 0), l=(0, 0, -.09 * u + .02 * d)); o['neck'] = dict(r=(-.45 * u + .75 * d, 0, 0)); o['head'] = dict(r=(.35 * u - .5 * d, 0, .15 * d)); o['arL'] = o['arR'] = dict(r=(-.6 * u - .9 * d, 0, 0)); leg(o, 'L', -.35 * d + .1 * u, .3 * u + .15 * d); leg(o, 'R', .45 * d + .1 * u, .3 * u); return o
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = tail({}, .3 * abs(w), .1 * w, t * 9); o['body'] = dict(l=(0, .1 * w, -.03 * abs(w)), r=(-.2 * w, .12 * w, 0)); o['neck'] = dict(r=(-.5 * w, 0, .3 * w)); o['head'] = dict(r=(.3 * w, 0, .4 * w)); [leg(o, k, .1 * w, .15 * abs(w)) for k in 'LR']; return o
    def death(t):
        d = ease(t, [(0, 0), (.5, 1), (.62, .94), (.74, 1), (1, 1)]); o = tail({}, .25 * d, -.05 * d, 1.5); o['root'] = dict(l=(.0, 0, .12 * d + .05 * S(min(1, t * 2) * math.pi)), r=(0, 1.5 * d, .15 * d)); o['body'] = dict(l=(0, 0, 0)); o['neck'] = dict(r=(.35 * d, 0, -.3 * d)); o['head'] = dict(r=(-.2 * d, 0, -.15 * d)); leg(o, 'L', -.25 * d, .45 * d); leg(o, 'R', .3 * d, .3 * d); return o
    return b, parts, B, None, {'Idle_Loop': (3.2, idle), 'Jog_Fwd_Loop': (.6, jog), 'Sword_Attack': (1.0, attack), 'Hit_Chest': (.5, hit), 'Death01': (1.2, death)}, 'Dustclaw raptor', 9500

# ------------------------------------------------------------------ Frostpeak and the Breach
def shard(p, d, h, r, bone, c1='4b8fb4', c2='e6f8ff', seed=0, g='58c8f0', k=.2):          # a six-sided splinter of ice or rift crystal
    p, d = np.array(p, float), np.array(d, float); d /= np.linalg.norm(d); a = np.cross(d, [.31, .87, .2]); a /= np.linalg.norm(a); b = np.cross(d, a); V = []
    for z, w in ((-.15, .8), (0, 1.), (.7, .8), (1., .02)): V += [p + d * h * z + (a * math.cos(i * 1.0472 + seed) + b * math.sin(i * 1.0472 + seed)) * r * w * (.85 + .3 * ((i * 7 + seed) % 5) / 5) for i in range(6)]
    F = [(q * 6 + i, q * 6 + (i + 1) % 6, q * 6 + 6 + (i + 1) % 6, q * 6 + 6 + i) for q in range(3) for i in range(6)]; o = mesh_obj('ice', V, F); o['keep'] = 1; w = verts(o); t = ((w - p) @ d) / h; paint(o, mix(col(c1), col(c2), ss(-.1, 1, t + (fbm(w * 22 + seed) - .5) * .4)), col(g)[None] * (k * ss(.8, 0, t))[:, None]); return tag(o, bone)
def make_gulper():                                                                       # an ice-shelf angler that hauls itself along on its fins, mostly mouth
    S, P2 = math.sin, 2 * math.pi; rn = np.random.default_rng(4)
    sh = [ball((0, .0, .5), (.42, .5, .4)), ball((0, .34, .5), (.33, .42, .33)), ball((0, -.24, .62), (.4, .34, .26)), limb([(0, .55, .48), (0, .95, .42), (0, 1.3, .4)], [.26, .15, .07], 18, 6), ball((0, 0, .2), (.34, .5, .14))]
    b = fuse(sh, .0125, 5); v, n = verts(b), norms(b); p = v.copy(); w_ = np.arctan2(p[:, 0], p[:, 2] - .45); sy, sx, sid = scallop(w_ * 3.4, p[:, 1] * 7.5 + 20); m = fbm(p * 5 + 3); po = fbm(p * 40, 2); mw = np.exp(-((p[:, 2] - .44 - .42 * p[:, 0] ** 2) / .055) ** 2) * ss(-.12, -.3, p[:, 1]); belly = ss(.4, .22, p[:, 2]); back = ss(.1, .6, n[:, 2])
    setverts(b, v + n * (.013 * ss(.9, .1, sy) * (1 - belly) * ss(-.3, -.05, p[:, 1]) + .02 * (m - .5) - .12 * mw)[:, None])
    c = mix(col('23405a'), col('6d9fb8'), ss(.25, .8, m * .6 + .3 * sid)); c = mix(c, col('d6ebf2'), back * ss(.42, .65, fbm(p * 7)) * .85); c = mix(c, col('b9c7c4'), belly * .85); c = mix(c, col('16293a'), ss(.12, .0, sy) * (1 - belly) * .5); c = mix(c, col('4a1822'), np.clip(mw * 1.3, 0, 1)); paint(b, c, col('3fa8d8')[None] * (ss(.7, .82, fbm(p * 14 + 6)) * (1 - belly) * .4)[:, None]); parts = []
    # the lower jaw: a trough full of teeth on its own hinge
    j_ = fuse([ball((0, -.3, .31), (.4, .4, .13)), ball((0, -.55, .33), (.27, .16, .1))], .011, 3); v, n = verts(j_), norms(j_); up = (n[:, 2] > .2) * np.exp(-((v[:, 0] / .33) ** 4 + ((v[:, 1] + .33) / .35) ** 4)); v = v - np.array([0, 0, .1]) * up[:, None]; setverts(j_, v); f = fbm(v * 9); paint(j_, mix(mix(col('5c7480'), col('c2cfcb'), f), mix(col('5a1a26'), col('a34852'), fbm(v * 14)), np.clip(up * 1.4, 0, 1))); parts.append(tag(j_, 'jaw'))
    for i in range(15): a = (i - 7) * .185; q = np.array([.36 * S(a), -.3 - .37 * math.cos(a), .39]); h = .15 + .09 * (i % 3 == 1) + .03 * rn.random(); o = limb([q, q + [S(a) * .03, -.02 * math.cos(a), h * .55], q + [-S(a) * .02, .03 * math.cos(a), h]], [.021, .016, .002], 7, 3); parts.append(tag(plain(o, '9db9c4', 'eef8f8'), 'jaw'))
    for i in range(13): a = (i - 6) * .2; q = np.array([.33 * S(a), -.27 - .3 * math.cos(a), .55]); h = .12 + .08 * (i % 3 == 0); o = limb([q, q + [S(a) * .03, -.03 * math.cos(a), -h * .55], q + [0, .01, -h]], [.02, .015, .002], 7, 3); parts.append(tag(plain(o, '9db9c4', 'eef8f8'), 'body'))
    for s in (1, -1):
        k = 'L' if s > 0 else 'R'; parts.append(eyeball((s * .285, -.37, .765), .08, (s * .75, -1, .1), 'body', 'd8fbff', '2fa6d0', glow=.8)); parts.append(tag(plain(ball((s * .29, -.32, .835), (.09, .085, .03), (0, s * .5, 0)), '1e3a50', '5f8ea6'), 'body'))
        V, F, nu, nv = [], [], 9, 5                                                     # a rayed fin that works as a flipper
        for i in range(nu + 1):
            for q in range(nv + 1): u, t = i / nu, q / nv; r_ = .12 + .5 * u * (1 - .18 * abs(S(t * 15))); a = -.75 + 1.35 * t; V.append((s * (.32 + r_ * math.cos(a * .8)), -.02 + r_ * S(a), .3 - .3 * u ** 1.3 + .02 * S(t * 25) * u))
        for i in range(nu):
            for q in range(nv): a = i * (nv + 1) + q; F.append((a, a + 1, a + nv + 2, a + nv + 1))
        o = mesh_obj('fin', V, F); mod(o, 'SUBSURF', levels=1); mod(o, 'SOLIDIFY', thickness=.03, offset=0); w = verts(o); ry = np.abs(S_(np.arctan2(w[:, 1] + .02, np.abs(w[:, 0]) - .3) * 14)); paint(o, mix(mix(col('1f4560'), col('7fb4c8'), ry), col('d5edf4'), ss(.55, .85, np.abs(w[:, 0])) * .6)); parts.append(tag(o, 'fin' + k))
    V, F = [], []                                                                       # tail fluke
    for i in range(8):
        for q in range(7): u, t = i / 7, q / 6 - .5; V.append((.015 * S(q * 2.), 1.2 + u * (.34 + .55 * abs(t)), .4 + t * (.12 + .95 * u)))
    for i in range(7):
        for q in range(6): a = i * 7 + q; F.append((a, a + 1, a + 8, a + 7))
    o = mesh_obj('fluke', V, F); mod(o, 'SOLIDIFY', thickness=.025, offset=0); w = verts(o); paint(o, mix(mix(col('1f4560'), col('7fb4c8'), np.abs(S_(w[:, 2] * 40))), col('d5edf4'), ss(1.45, 1.75, w[:, 1]) * .7)); parts.append(tag(o, 'tail2'))
    for i in range(9): y = -.3 + i * .14; z = (.86, .885, .9, .89, .87, .83, .78, .71, .63)[i]; parts.append(shard((rn.uniform(-.05, .05), y, z - .03), (rn.uniform(-.35, .35), .5, 1), .26 - .02 * abs(i - 3) + .05 * rn.random(), .045, 'body' if i < 7 else 'tail1', seed=i))
    lt = limb([(0, -.3, .84), (0, -.38, 1.14), (0, -.58, 1.28), (0, -.76, 1.2)], [.028, .017, .012, .01], 8, 6); parts.append(tag(plain(lt, '23405a', '6d9fb8'), 'lure')); e = ball((0, -.79, 1.14), .058, seg=14); parts.append(tag(paint(e, col('e6fcff'), col('8fe8ff')), 'lure'))
    bones = {'root': (None, (0, 0, 0), (0, 0, .1), 0), 'body': ('root', (0, .15, .45), (0, -.4, .55), 0), 'jaw': ('body', (0, -.02, .4), (0, -.6, .32), 0), 'lure': ('body', (0, -.3, .84), (0, -.76, 1.2), 0), 'tail1': ('body', (0, .5, .48), (0, .9, .43), 0), 'tail2': ('tail1', (0, .9, .43), (0, 1.35, .4), 0), 'finL': ('body', (.32, 0, .32), (.8, 0, .05), 0), 'finR': ('body', (-.32, 0, .32), (-.8, 0, .05), 0)}
    def wt(p): y = p[:, 1]; a, c_ = ss(.35, .7, y), ss(.78, 1.08, y); return {'body': 1 - a, 'tail1': a * (1 - c_), 'tail2': a * c_}
    def base(o, ph, A, jw): o['tail1'] = dict(r=(0, 0, A * S(ph))); o['tail2'] = dict(r=(0, 0, A * 1.5 * S(ph - .9))); o['jaw'] = dict(r=(jw, 0, 0)); o['lure'] = dict(r=(.12 * S(ph + 1), .12 * S(ph * 1.0 + 2), 0)); return o
    def idle(t): a = S(t * P2); o = base({}, t * P2, .18, .1 + .06 * a); o['body'] = dict(r=(-.03 * a, 0, 0), l=(0, 0, .015 * a)); o['finL'] = dict(r=(0, .08 * a, 0)); o['finR'] = dict(r=(0, -.08 * a, 0)); return o
    def jog(t): a = t * P2; h = max(0, S(a)); o = base({}, a, .38, .16 + .22 * h); o['root'] = dict(l=(0, 0, .13 * h)); o['body'] = dict(r=(-.26 * h + .12 * max(0, -S(a)), 0, .09 * S(a))); o['finL'] = dict(r=(0, .45 * S(a + .5), .55 * math.cos(a + .5))); o['finR'] = dict(r=(0, -.45 * S(a + .5), -.55 * math.cos(a + .5))); return o
    def attack(t): w = ease(t, [(0, 0), (.36, 1), (.5, -1), (.68, -.7), (1, 0)]); jw = ease(t, [(0, .1), (.36, .75), (.46, .85), (.52, -.06), (.7, -.04), (1, .1)]); f = ease(t, [(0, 0), (.36, -.15), (.5, .6), (.68, .55), (1, 0)]); o = base({}, t * 9, .3, jw); o['root'] = dict(l=(0, -f, .2 * max(0, 1 - abs(t - .45) * 9))); o['body'] = dict(r=(-.38 * w, 0, 0)); o['finL'] = dict(r=(0, .3 * w, .4 * w)); o['finR'] = dict(r=(0, -.3 * w, -.4 * w)); return o
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = base({}, t * 9, .4, .3 * abs(w)); o['body'] = dict(r=(-.35 * w, .15 * w, .2 * w)); return o
    def death(t): d = ease(t, [(0, 0), (.2, -.12), (.65, 1), (1, 1)]); o = base({}, t * 8, .4 * (1 - t), .5 * d); o['body'] = dict(r=(0, 1.5 * d, 0), l=(0, 0, .03 * d)); o['finL'] = dict(r=(0, -.5 * d, 0)); o['finR'] = dict(r=(0, .7 * d, 0)); return o
    return b, parts, bones, wt, {'Idle_Loop': (2.4, idle), 'Jog_Fwd_Loop': (.85, jog), 'Sword_Attack': (1.1, attack), 'Hit_Chest': (.55, hit), 'Death01': (1.3, death)}, 'Frozen gulper', 8500
S_ = np.sin
def make_jelly(void=False):                                                              # a drifting bell with a skirt of arms; the Breach's cousin has a beak and too many eyes
    S, P2 = math.sin, 2 * math.pi; Z = 1.35
    if not void: sh = [ball((0, 0, Z), (.44, .44, .34)), ball((0, 0, Z + .12), (.33, .33, .3)), ball((0, 0, Z - .16), (.48, .48, .12))]
    else: sh = [limb([(0, .1, Z - .3), (0, .1, Z), (0, .16, Z + .35), (0, .3, Z + .72)], [.3, .36, .27, .03], 26, 8), ball((0, -.04, Z - .16), (.34, .33, .26))] + [limb([(s * .2, .2, Z + .35), (s * .46, .3, Z + .42), (s * .56, .36, Z + .62)], [.12, .07, .01], 12, 5) for s in (1, -1)]
    b = fuse(sh, .0125, 5); v, n = verts(b), norms(b); p = v.copy(); q = p - [0, 0, Z]; an = np.arctan2(q[:, 0], q[:, 1]); m = fbm(p * 5 + 2); f2 = fbm(p * 30, 3); rib = np.cos(an * (12 if not void else 9)); low = ss(-.02, -.2, q[:, 2])
    if not void:
        setverts(b, v + n * (.016 * rib * ss(.35, -.1, q[:, 2]) + .02 * (m - .5))[:, None] - np.array([0, 0, 1]) * (low * .035 * np.cos(an * 12))[:, None]); vein = ss(.05, .0, np.abs(fbm(p * 6 + 9, 3) - .5)); c = mix(col('4f93b8'), col('cfeaf3'), ss(-.1, .42, q[:, 2] + (m - .5) * .4)); c = mix(c, col('2d6a94'), low * .7); c = mix(c, col('f2fbfd'), vein * .7); d, i_ = cells(p * 9); c = mix(c, col('f5fdff'), ss(.24, .1, d) * (i_ > .5) * .8); paint(b, c, col('4fb8e0')[None] * (.16 + .5 * vein * (1 - low) + .35 * low * ss(.2, .9, rib))[:, None])
    else:
        sp, i_ = cells(p * 11); spot = ss(.3, .16, sp) * (i_ > .45); setverts(b, v + n * (.012 * rib * low + .02 * (m - .5) + .006 * (f2 - .5) + .01 * spot)[:, None]); c = mix(col('251a3c'), col('6b4a8c'), ss(.25, .8, m * .6 + f2 * .4)); c = mix(c, col('a47fc0'), (n[:, 1] < -.2) * low * .5); c = mix(c, col('ff9df0'), spot); paint(b, c, col('d65ae8')[None] * (spot * .8)[:, None])
    parts = []; bones = {'root': (None, (0, 0, 0), (0, 0, .1), 0), 'bell': ('root', (0, 0, Z - .2), (0, 0, Z + .3), 0)}; N = 8; arms = []
    for i in range(N):
        a = (i + .5) / N * P2; r0 = .3 if not void else .23; L = (1.0 if i % 2 else .78) * (1 if not void else 1.12); d = np.array([S(a), math.cos(a), 0]); P = [d * r0 + [0, 0, Z - .2], d * (r0 + .1) + [0, 0, Z - .2 - L * .3], d * (r0 + .05) + [0, 0, Z - .2 - L * .65], d * (r0 + .16) + [0, 0, Z - .2 - L]]; k = 1 if not void else 1.7; o = limb(P, [.045 * k, .036 * k, .024 * k, .006], 10, 6); w = verts(o); t = (Z - .2 - w[:, 2]) / L; bd = S_(t * 60); setverts(o, w + norms(o) * (.005 * k * bd)[:, None])
        if not void: paint(o, mix(col('5fa3c4'), col('e4f6fa'), t), col('58c8f0')[None] * (.18 + .5 * ss(.75, 1, t))[:, None])
        else: inn = ((w - (d * (r0 + .08))) @ d) < 0; paint(o, mix(mix(col('2a1d44'), col('7a569c'), fbm(w * 18)), col('d9a8d8'), inn * ss(-.2, .6, bd) * .8), col('d65ae8')[None] * (.8 * ss(.86, 1, t))[:, None])
        o['bone'] = 'x'; parts.append(o); bones[f'a{i}'] = ('bell', tuple(P[0]), tuple(P[1]), 0); bones[f'b{i}'] = (f'a{i}', tuple(P[1]), tuple(P[2]), 0); bones[f'c{i}'] = (f'b{i}', tuple(P[2]), tuple(P[3]), 0); o['chain'] = i; arms.append((a, d))
    if not void:
        for s in (1, -1): parts.append(eyeball((s * .165, -.4, Z - .02), .062, (s * .25, -1, 0), 'bell', '0c1e2c', '071019', glow=.0)); parts.append(tag(paint(ball((s * .185, -.452, Z + .005), .014, seg=8), col('ffffff'), col('bfefff')), 'bell'))
        for i in range(11): a = i * 2.4; r_ = .07 + .025 * i; parts.append(shard((r_ * S(a), r_ * math.cos(a), Z + .36 - .3 * r_ ** 1.5), (S(a) * r_ * 2.4, math.cos(a) * r_ * 2.4, 1), .24 - .012 * i, .036, 'bell', seed=i))
    else:
        for x, z, r_ in ((0, .02, .105), (.17, .1, .056), (-.17, .1, .056), (.215, -.05, .043), (-.215, -.05, .043)): y = -.33 + .5 * abs(x); parts.append(eyeball((x, y, Z - .14 + z), r_, (x * 2.2, -1, .05), 'bell', 'ffd65a', 'b0482a', slit=1, glow=.55))
        for i in range(6): parts.append(shard((.08 * (-1) ** i, .3 + .02 * i, Z - .1 + .12 * i), (.4 * (-1) ** i, 1, .5), .2, .036, 'bell', '43278c', 'e2b6ff', i, 'b45af0', .5))
    def wt(p): return {'bell': np.ones(len(p))}
    def limbs(o, fn):
        for i, (a, d) in enumerate(arms):
            for g, nm in enumerate('abc'): u, tw = fn(i, a, g); o[nm + str(i)] = dict(r=(-u * d[1] * -1, -u * d[0], tw))      # u > 0 opens the arm outward
        return o
    def idle(t): a = S(t * P2); o = limbs({}, lambda i, an, g: (.06 + .14 * S(t * P2 - .8 * g + i * .5), 0)); o['root'] = dict(l=(0, 0, .06 * S(t * P2 + .6))); o['bell'] = dict(s=(1 + .05 * a, 1 + .05 * a, 1 - .06 * a)); return o
    def jog(t): a = S(t * P2); o = limbs({}, lambda i, an, g: (.25 * S(t * P2 - .9 * g - 1.) - .1, 0)); o['root'] = dict(r=(.5, 0, 0), l=(0, 0, .07 * S(t * P2 + .8))); o['bell'] = dict(s=(1 + .1 * a, 1 + .1 * a, 1 - .12 * a)); return o
    def attack(t): w = ease(t, [(0, 0), (.36, 1), (.5, -.75), (.68, -.5), (1, 0)]); f = ease(t, [(0, 0), (.36, -.2), (.5, .45), (.7, .4), (1, 0)]); o = limbs({}, lambda i, an, g: (.62 * w * (1 if g < 2 else 1.3), 0)); o['root'] = dict(r=(-.75 * max(0, w) + .1 * min(0, w), 0, 0), l=(0, -f, .1 * w)); o['bell'] = dict(s=(1 + .14 * w, 1 + .14 * w, 1 - .16 * w)); return o
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = limbs({}, lambda i, an, g: (.4 * w, 0)); o['root'] = dict(l=(0, .16 * w, 0), r=(-.5 * w, .3 * w, 0)); o['bell'] = dict(s=(1 + .15 * w, 1 + .15 * w, 1 - .2 * w)); return o
    def death(t): d = ease(t, [(0, 0), (.15, -.06), (.7, 1), (1, 1)]); o = limbs({}, lambda i, an, g: ((.55, .5, .2)[g] * d, 0)); o['root'] = dict(l=(0, 0, -(Z - .5) * d), r=(.25 * d, .35 * d, 0)); o['bell'] = dict(s=(1 + .3 * d, 1 + .3 * d, 1 - .55 * d)); return o
    return b, parts, bones, wt, {'Idle_Loop': (2.6, idle), 'Jog_Fwd_Loop': (1.0, jog), 'Sword_Attack': (1.1, attack), 'Hit_Chest': (.55, hit), 'Death01': (1.3, death)}, 'Void squidle' if void else 'Frost glub', 8500
def make_glub(): return make_jelly()
def make_squidle(): return make_jelly(True)

def make_scolitex():                                                                     # a rift centipede, reared up to strike
    S, P2 = math.sin, 2 * math.pi; N = 11; C = [(0, -.62, 1.0), (0, -.52, .84), (0, -.4, .66), (0, -.24, .48), (0, -.02, .36), (0, .24, .32), (0, .5, .31), (0, .76, .3), (0, 1.02, .29), (0, 1.27, .27), (0, 1.5, .25)]; C = [np.array(c) for c in C]; W = [.17, .19, .21, .225, .23, .23, .225, .21, .19, .165, .13]
    b = fuse([limb(C + [np.array([0, 1.72, .22])], [w * .62 for w in W] + [.03], 16, 5)], .012, 3); p = verts(b); paint(b, mix(col('2a1a34'), col('7c5a86'), fbm(p * 14)), col('b04ae0') * .1); parts = []; bones = {'root': (None, (0, 0, 0), (0, 0, .1), 0)}; order = [4, 3, 2, 1, 0]; bones['s4'] = ('root', tuple(C[4]), tuple(C[5]), 0)
    for i in order[1:]: bones[f's{i}'] = (f's{i + 1}', tuple(C[i + 1]), tuple(C[i]), 0)
    for i in range(5, N): bones[f's{i}'] = (f's{i - 1}', tuple(C[i]), tuple(C[i + 1]) if i + 1 < N else (0, 1.75, .22), 0)
    for i in range(N):
        d = (C[min(N - 1, i + 1)] - C[max(0, i - 1)]); d /= np.linalg.norm(d); up = np.cross(np.array([1., 0, 0]), d); up *= np.sign(up[2] + 1e-6) if abs(up[2]) > .2 else 1; w = W[i]; rot = Matrix((Vector((1, 0, 0)), Vector(d), Vector(up))).transposed().to_euler(); o = fuse([ball(C[i] + up * w * .22, (w, .165, w * .62), rot, 26)], .0105, 1); v, n = verts(o), norms(o); q = v - C[i]; a = q @ d; f = fbm(v * 12 + i); f2 = fbm(v * 40); ri = np.exp(-((a - .1) / .02) ** 2) + np.exp(-(q[:, 0] / .018) ** 2) * .7; setverts(o, v + n * (.012 * ri + .005 * (f2 - .5))[:, None]); g = ss(.0, .5, n @ up)
        c = mix(col('1b2438'), col('4a6484'), ss(.3, .8, f * .6 + f2 * .4)); c = mix(c, col('a9c4d6'), ri * .6 * g); ln = np.exp(-((np.abs(q[:, 0]) - w * .55) / .012) ** 2) * g; c = mix(c, col('d08aff'), ln); paint(o, c, col('a94af0')[None] * (ln * .8)[:, None]); parts.append(tag(o, f's{i}'))
        parts.append(shard(C[i] + up * w * .75, up + d * .7, .13 + .05 * (i % 2), .026, f's{i}', '3f2a88', 'e0b8ff', i, 'b45af0', .5))
        if i in (0,): continue
        for s in (1, -1):                                                                # jointed legs: on the ground behind, held out as blades in front
            h = C[i] + np.array([s * w * .8, 0, 0]) - up * w * .1; gd = i >= 4; kn = h + (np.array([s * .26, .04, .16]) if gd else np.array([s * .24, 0, .12])); ft = np.array([h[0] + s * .42, h[1] + .06, .0]) if gd else h + np.array([s * .3, -.3, -.12]); o = limb([h, kn, lerp3(kn, ft, .55) + np.array([s * .03, 0, .02]), ft], [.034, .026, .018, .003], 7, 4); wv = verts(o); paint(o, mix(mix(col('2b3a54'), col('6f8cac'), fbm(wv * 20)), col('d9b0ff'), ss(.2, .0, np.linalg.norm(wv - ft, axis=1)) * .7)); k = f'l{i}' + ('L' if s > 0 else 'R'); bones[k] = (f's{i}', tuple(h), tuple(kn), 0); parts.append(tag(o, k))
    H = C[0]; o = fuse([ball(H + [0, -.12, .02], (.17, .2, .12), (.35, 0, 0)), ball(H + [0, -.25, -.03], (.12, .1, .08))], .0095, 2); v, n = verts(o), norms(o); f = fbm(v * 13); paint(o, mix(mix(col('1b2438'), col('55708f'), f), col('b9d2e0'), ss(.5, .9, n[:, 2]) * .3)); parts.append(tag(o, 's0'))
    for s in (1, -1):
        for x, y, z, r_ in ((.1, -.27, .06, .032), (.055, -.32, .055, .024), (.13, -.19, .05, .022)): e = ball(H + [s * x, y, z], r_, seg=12); parts.append(tag(paint(e, col('f6dcff'), col('d66aff')), 's0'))
        m = H + np.array([s * .1, -.27, -.06]); o = limb([m, m + [s * .13, -.12, -.03], m + [s * .08, -.27, -.07], m + [-s * .05, -.34, -.08]], [.038, .034, .021, .003], 9, 5); k = 'md' + ('L' if s > 0 else 'R'); bones[k] = ('s0', tuple(m), tuple(m + [s * .1, -.2, -.05]), 0); parts.append(tag(paint(o, mix(col('20182c'), col('e9d3c6'), ss(-.15, -.33, verts(o)[:, 1] - m[1]))), k))
        o = limb([H + [s * .06, -.2, .1], H + [s * .22, -.34, .34], H + [s * .4, -.28, .52], H + [s * .56, -.1, .6]], [.016, .012, .008, .003], 7, 6); k = 'an' + ('L' if s > 0 else 'R'); bones[k] = ('s0', tuple(H + [s * .06, -.2, .1]), tuple(H + [s * .3, -.32, .4]), 0); parts.append(tag(plain(o, '2b3a54', '8fa9c4'), k))
        o = limb([C[-1] + [s * .06, .12, .0], C[-1] + [s * .14, .34, .1], C[-1] + [s * .1, .56, .3]], [.03, .022, .002], 8, 5); parts.append(tag(paint(o, mix(col('2b3a54'), col('e0b8ff'), ss(1.7, 2.05, verts(o)[:, 1])), col('a94af0')[None] * ss(1.8, 2.05, verts(o)[:, 1])[:, None] * .6), f's{N - 1}'))
    def wt(p):
        W_ = {}
        for i in range(N): W_[f's{i}'] = np.exp(-(np.linalg.norm(p - C[i], axis=1) / .13) ** 2) + 1e-9
        return W_
    def crawl(o, ph, A, fr=0.):
        for i in range(5, N): o[f's{i}'] = dict(r=(0, 0, A * S(ph - .75 * (i - 5))))
        for i in range(1, N):
            for s, k in ((1, 'L'), (-1, 'R')): q = ph * 1. - .75 * i + (math.pi if s < 0 else 0); o[f'l{i}{k}'] = dict(r=(0, -s * .28 * max(0, S(q)), s * .42 * math.cos(q))) if i >= 4 else dict(r=(0, s * (.15 * S(ph + i) + fr), 0))
        return o
    def neck(o, a, yaw=0): [o.__setitem__(f's{i}', dict(r=(a[i], 0, yaw * .25))) for i in (3, 2, 1, 0)]; return o
    def jaws(o, a): o['mdL'] = dict(r=(0, 0, a)); o['mdR'] = dict(r=(0, 0, -a)); return o
    def feel(o, t): o['anL'] = dict(r=(.2 * S(t * 2 + 1), .15 * S(t), 0)); o['anR'] = dict(r=(.2 * S(t * 2), -.15 * S(t + 1), 0)); return o
    def idle(t): a = t * P2; o = crawl({}, a, .05); return feel(jaws(neck(o, {3: .04 * S(a), 2: .05 * S(a - .5), 1: .05 * S(a - 1), 0: .08 * S(a - 1.5)}, .16 * S(a)), .12 + .12 * S(a * 2)), a)
    def jog(t): a = t * P2; o = crawl({}, a, .2); o['root'] = dict(r=(0, 0, .07 * S(a + 1))); return feel(jaws(neck(o, {3: .22, 2: .14, 1: .02, 0: -.28}, -.2 * S(a + .6)), .2), a)
    def attack(t): w = ease(t, [(0, 0), (.36, 1), (.49, -1), (.66, -.8), (1, 0)]); f = ease(t, [(0, 0), (.36, -.15), (.49, .5), (.68, .45), (1, 0)]); o = crawl({}, t * 5, .1, .4 * w); o['root'] = dict(l=(0, -f, 0)); return feel(jaws(neck(o, {3: -.3 * w, 2: -.28 * w, 1: -.12 * w, 0: .3 * w}), .1 + .65 * max(0, w) - .2 * max(0, -w)), t * 7)
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = crawl({}, 1., .2 * w, .3 * w); return jaws(neck(o, {3: -.25 * w, 2: -.25 * w, 1: -.2 * w, 0: -.3 * w}, .8 * w), .4 * abs(w))
    def death(t):
        d = ease(t, [(0, 0), (.2, -.15), (.7, 1), (1, 1)]); o = crawl({}, 2. + t * 6 * (1 - t), .25 * d); o['root'] = dict(r=(0, 2.6 * d, 0), l=(0, 0, .3 * d))
        for i in range(1, N): o[f'l{i}L'] = dict(r=(0, 1.0 * d, 0)); o[f'l{i}R'] = dict(r=(0, -1.0 * d, 0))
        return jaws(neck(o, {3: .2 * d, 2: .25 * d, 1: .2 * d, 0: .1 * d}), .5 * d)
    return b, parts, bones, wt, {'Idle_Loop': (2.2, idle), 'Jog_Fwd_Loop': (.62, jog), 'Sword_Attack': (1.0, attack), 'Hit_Chest': (.55, hit), 'Death01': (1.2, death)}, 'Xeno scolitex', 12500
def lerp3(a, b, t): return np.array(a) * (1 - t) + np.array(b) * t
def make_oculi():                                                                        # a great eye hatching out of a stone chrysalis
    S, P2 = math.sin, 2 * math.pi; Z = 1.35; O = np.array([0, 0, Z]); b = ball(O, .36, seg=72); apply(b); w = (verts(b) - O) / .36; fr = -w[:, 1]; r = np.arccos(np.clip(fr, -1, 1)); an = np.arctan2(w[:, 0], w[:, 2]); f = fbm(w * 5); ir = .5 + .5 * S_(an * 30 + 5 * f); R1, R0 = .62, .24; setverts(b, verts(b) + w * (.02 * ss(R1 + .05, R1 - .1, r) - .012 * ss(R0 + .03, R0, r))[:, None])
    c = mix(col('c9b9c6'), col('8a5a80'), ss(.8, 2.2, r)); vn = ss(.035, .0, np.abs(fbm(w * 4.5 + 7, 4) - .5)) * ss(.6, .8, r); c = mix(c, col('8c1f5a'), vn * .85); k = mix(col('ff9a3a'), col('b0259a'), ss(.24, .6, r)); k = mix(k, col('ffe08a'), ir * ss(.6, .3, r) * .6); c = mix(c, k, ss(R1, R1 - .03, r)); c = mix(c, col('2a0a2c'), np.exp(-((r - R1) / .03) ** 2) * .9); sl = np.hypot(w[:, 0] * 2.6, w[:, 2] * .8); c = mix(c, col('050308'), ss(.24, .19, sl) * (fr > .5)); paint(b, c, k * (ss(R1, R1 - .06, r) * ss(.18, .26, sl) * .6)[:, None] + col('c03aa0')[None] * (vn * .25)[:, None]); parts = []; bones = {'root': (None, (0, 0, 0), (0, 0, .1), 0), 'eye': ('root', tuple(O), (0, -.4, Z), 0), 'shell': ('root', (0, .1, Z), (0, .5, Z), 0)}; P = []
    for i in range(6):                                                                   # six husk petals round it, hinged at the back
        a = (i + .5) / 6 * P2; d = np.array([S(a), 0, math.cos(a)]); V, F = [], []; tv = np.cross(d, [0, 1., 0])
        for u in range(15):
            for q in range(9): t = u / 14; x = q / 8 * 2 - 1; th = 2.75 - t * 2.05; rr = .43 + .05 * S(t * 3.1) + (.13 * max(0, t - .72) / .28 if t > .72 else 0); wd = .55 * S(min(1, .22 + t * 1.05) * 2.6) * (1 - .9 * max(0, t - .75) / .25); aa = x * wd; dd = d * math.cos(aa) + tv * S(aa); V.append(O + dd * rr * S(th) + np.array([0, -1., 0]) * rr * math.cos(th))
        for u in range(14):
            for q in range(8): k0 = u * 9 + q; F.append((k0, k0 + 1, k0 + 10, k0 + 9))
        o = mesh_obj('petal', V, F); mod(o, 'SUBSURF', levels=2); mod(o, 'SOLIDIFY', thickness=.05, offset=1); v, n = verts(o), norms(o); q = v - O; f = fbm(v * 9 + i); f2 = fbm(v * 34); inner = (n * (q / np.linalg.norm(q, axis=1)[:, None])).sum(1) < 0; ridg = S_(np.linalg.norm(q @ np.stack([d, tv], 1), axis=1) * 70 + 6 * f); setverts(o, v + n * ((.012 * ridg + .016 * (f - .5) + .006 * (f2 - .5)) * ~inner)[:, None]); c = mix(mix(col('252a40'), col('5d6a8c'), ss(.25, .8, f * .6 + f2 * .4)), col('a9b6cc'), ss(.4, 1, ridg) * .4); c = mix(c, mix(col('5a1f4c'), col('b8518c'), f), inner * 1.); cr = ss(.025, .0, np.abs(f - .52)) * ~inner; c = mix(c, col('ff8ae0'), cr); paint(o, c, col('d84ab8')[None] * (cr * .8 + inner * .12)[:, None]); bones[f'p{i}'] = ('shell', tuple(O + d * .17 + [0, .4, 0]), tuple(O + d * .45), 0); parts.append(tag(o, f'p{i}')); P.append(d)
    for i in range(5):                                                                   # nerves trailing from the husk
        a = (i - 2) * .5; q = O + np.array([.16 * S(a * 1.4), .3, -.22 + .04 * abs(i - 2)]); L = .75 - .1 * abs(i - 2); o = limb([q, q + [S(a) * .1, .14, -L * .4], q + [S(a) * .05, .1, -L * .75], q + [S(a) * .16, .22, -L]], [.05, .034, .022, .004], 9, 6); v = verts(o); t = (q[2] - v[:, 2]) / L; setverts(o, v + norms(o) * (.005 * S_(t * 55))[:, None]); parts.append(tag(paint(o, mix(col('3a2140'), col('c676ac'), t), col('d84ab8')[None] * (.7 * ss(.8, 1, t))[:, None]), f'n{i}')); bones[f'n{i}'] = ('shell', tuple(q), tuple(q + [0, .1, -L * .5]), 0)
    for i in range(7): a = i * .9; parts.append(shard(O + np.array([.2 * S(a), .4, .2 * math.cos(a)]), (S(a) * .8, 1, math.cos(a) * .8), .26 + .07 * (i % 2), .042, 'shell', '43278c', 'e2b6ff', i, 'b45af0', .5))
    def wt(p): return {'eye': np.ones(len(p))}
    def pose(o, op, ph, nz=.12):                                                         # op > 0 opens the husk
        for i, d in enumerate(P): o[f'p{i}'] = dict(r=(op * d[2] * -1, 0, op * d[0] * 1.))
        for i in range(5): o[f'n{i}'] = dict(r=(nz * S(ph + i), nz * S(ph * 1. + i * 1.7), 0))
        return o
    def idle(t): a = t * P2; o = pose({}, .05 + .06 * S(a), a); o['root'] = dict(l=(0, 0, .06 * S(a + 1))); o['eye'] = dict(r=(.12 * S(a * 2), 0, .22 * S(a))); return o
    def jog(t): a = t * P2; o = pose({}, -.05 + .1 * S(a), a, .3); o['root'] = dict(r=(.3, 0, 0), l=(0, 0, .06 * S(a))); o['eye'] = dict(r=(-.28, 0, .1 * S(a))); return o
    def attack(t): w = ease(t, [(0, 0), (.36, 1), (.5, -.8), (.7, -.5), (1, 0)]); f = ease(t, [(0, 0), (.36, .2), (.5, -.3), (.7, -.2), (1, 0)]); op = ease(t, [(0, .05), (.34, -.25), (.46, .75), (.72, .6), (1, .05)]); o = pose({}, op, t * 9, .4); o['root'] = dict(l=(0, f, .08 * w), r=(-.25 * w, 0, 0)); o['eye'] = dict(s=(1 + .16 * max(0, -w),) * 3); return o
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = pose({}, .4 * w, t * 9, .5); o['root'] = dict(l=(0, .16 * w, 0), r=(-.5 * w, .4 * w, 0)); o['eye'] = dict(r=(.4 * w, 0, .6 * w)); return o
    def death(t): d = ease(t, [(0, 0), (.15, -.06), (.7, 1), (1, 1)]); o = pose({}, .95 * d, t * 6, .5 * (1 - t)); o['root'] = dict(l=(0, 0, -(Z - .42) * d), r=(-.5 * d, .3 * d, 0)); o['eye'] = dict(r=(-.9 * d, 0, 0)); return o
    return b, parts, bones, wt, {'Idle_Loop': (2.8, idle), 'Jog_Fwd_Loop': (1.0, jog), 'Sword_Attack': (1.1, attack), 'Hit_Chest': (.55, hit), 'Death01': (1.2, death)}, 'Oculichrysalis', 11000
def make_xblob():                                                                        # what crawls out when the Breach touches a pond
    b, parts, bones, wt, clips, _, tris = make_ooze(); p = verts(b); recolour(b, '1a1236', '7a6fd0', .08, '7a4af0')
    for q in parts: bpy.data.objects.remove(q)
    parts = [eyeball((0, -.46, .52), .125, (0, -1, .1), 'low', 'ffd65a', 'c0482a', 1, .5)]
    for x, y, z, r, k in ((.24, -.36, .68, .07, 'low'), (-.25, -.34, .66, .085, 'low'), (.16, -.2, .98, .062, 'top'), (-.14, -.12, 1.04, .05, 'top'), (.37, -.2, .48, .05, 'low'), (-.4, -.18, .5, .045, 'low'), (.02, -.3, .84, .045, 'top')): parts.append(eyeball((x, y, z), r, (x * 1.6, -1, .3), k, 'ffd65a', 'c0482a', 1, .5))
    for i in range(9): a = i * .75 + .5; parts.append(shard((.27 * S_(a), .16 + .22 * math.cos(a), .8 - .02 * i), (S_(a), math.cos(a), 1.1), .24 + .07 * (i % 3), .045, 'top', '43278c', 'e2b6ff', i, 'b45af0', .5))
    return b, parts, bones, wt, clips, 'Xeno blobling', 8000

# ------------------------------------------------------------------ the Infernal Rift
def webwing(parts, s, sho, elb, wri, tips, hip, b1, b2, c1, c2, vein, glow=.3, cut=.26):       # a dragon's wing: three long fingers and the skin between them
    P = lambda q: np.array([s * q[0], q[1], q[2]]); sho, elb, wri, hip = P(sho), P(elb), P(wri), P(hip); tips = [P(q) for q in tips]; F_ = [(wri, (wri + t) / 2 + [s * .05, -.05, .07], t) for t in tips]
    cv = lambda q, t: (1 - t) ** 2 * q[0] + 2 * t * (1 - t) * q[1] + t * t * q[2]
    def web(f0, f1, bn, sag, k, nv=13, nu=11):
        V, F = [], []
        for i in range(nv):
            for q in range(nu): t, w = i / (nv - 1), q / (nu - 1); bow = math.sin(w * math.pi); t2 = t * (1 - k * bow * t); V.append(f0(t2) * (1 - w) + f1(t2) * w - np.array([0, 0, sag * bow * t]))
        for i in range(nv - 1):
            for q in range(nu - 1): a = i * nu + q; F.append((a, a + 1, a + nu + 1, a + nu))
        o = mesh_obj('web', V, F); mod(o, 'SOLIDIFY', thickness=.007, offset=0); w = verts(o); f = fbm(w * 9); ve = ss(.024, .004, np.abs(fbm(w * 7 + 5) - .5)); lit = ss(.35, .8, fbm(w * 3 + 2)); paint(o, mix(mix(col(c1), col(c2), f * .7 + lit * .3), col(vein), ve * .8), col(vein)[None] * (ve * glow + lit * glow * .16)[:, None]); o['keep'] = 1; parts.append(tag(o, bn))
    for i in range(len(tips) - 1): web(lambda t, i=i: cv(F_[i], t), lambda t, i=i: cv(F_[i + 1], t), b2, .06, cut)
    n = len(tips) - 1; web(lambda t: cv(F_[n], t), lambda t: (1 - t) * wri + t * hip + np.array([0, .06 * math.sin(t * math.pi), 0]), b1, .05, cut * 1.15)
    o = mesh_obj('web', [sho, elb, wri, wri * .5 + hip * .5 + np.array([0, .06, 0]), hip, hip * .4 + sho * .6], [(0, 1, 5), (1, 3, 5), (1, 2, 3), (3, 4, 5)]); mod(o, 'SUBSURF', subdivision_type='SIMPLE', levels=2); mod(o, 'SOLIDIFY', thickness=.007, offset=0); w = verts(o); paint(o, mix(col(c1), col(c2), fbm(w * 9))); o['keep'] = 1; parts.append(tag(o, b1))
    parts.append(tag(plain(limb([sho, elb, wri], [.05, .036, .026], 11, 5), c1, c2), b1))
    for q in F_: parts.append(tag(plain(limb([cv(q, t) for t in (0, .33, .66, 1)], [.022, .016, .011, .003], 7, 4), c1, 'a08468'), b2))
    parts.append(tag(plain(limb([wri, wri + P((.03, -.08, .06)), wri + P((.05, -.16, .03))], [.02, .014, .001], 7, 3), '1a1210', 'd8c8a0'), b1))
def make_drake(big=True):                                                               # a young fire dragon on the wing; the whelp is all head and belly
    H = 1. if big else 1.42; K = 1. if big else 1.12; pal = ('1f1413', '6e2b1e', 'b5603c') if big else ('3a1710', 'a8461f', 'e08a48'); LV = ('ff5a12', 'ffd070')
    hd = np.array([0, -.62, 1.02]) if big else np.array([0, -.4, .98]); nk = [(0, -.2, .8), (0, -.4, .95), tuple(hd + [0, .1, -.02])] if big else [(0, -.16, .78), (0, -.28, .9), tuple(hd + [0, .09, -.03])]
    sh = [ball((0, .06, .7), (.15 * K, .24, .15 * K)), ball((0, -.13, .73), (.165 * K, .18, .17 * K)), limb(nk, [.115, .085, .078 * H], 16, 6), ball(hd, (.085 * H, .105 * H, .078 * H)), limb([hd + [0, -.05 * H, .0], hd + [0, -.15 * H, -.02 * H], hd + [0, -.25 * H, -.03 * H]], [.072 * H, .055 * H, .036 * H], 14, 5), limb([hd + [0, -.02, -.05 * H], hd + [0, -.14 * H, -.07 * H], hd + [0, -.225 * H, -.07 * H]], [.05 * H, .036 * H, .022 * H], 12, 4), limb([(0, .22, .7), (0, .5, .66), (0, .82, .56), (0, 1.12, .5), (0, 1.36, .54)], [.125, .085, .055, .03, .008], 14, 7)]
    for s in (1, -1): sh += [ball(hd + [s * .045 * H, -.055 * H, .05 * H], (.03 * H, .06 * H, .022 * H)), ball((s * .11, .12, .63), (.075, .12, .12), (.3, 0, 0)), ball((s * .11, -.18, .68), (.06, .08, .1)), ball(hd + [s * .024 * H, -.235 * H, .0], (.015 * H, .02 * H, .014 * H))]
    b = fuse(sh, .0076, 3); v, n = verts(b), norms(b); p = v.copy(); q = (p - hd) / H; d, ii = cells(p * 26); d2, _ = cells(p * 52); m = fbm(p * 5 + 1); top = ss(-.1, .5, n[:, 2]); bel = ss(-.15, -.65, n[:, 2]) + ss(-.3, -.8, n[:, 1]) * (p[:, 2] > .7) * (p[:, 1] > hd[1] + .08); bel = np.clip(bel, 0, 1) * ss(.12, .08, np.abs(p[:, 0]) * (1 if big else .85)); bar = np.sin((p[:, 1] * 60 - p[:, 2] * 26)); cr = ss(.02, .004, np.abs(fbm(p * 6 + 9, 3) - .5)) * ss(.4, .58, fbm(p * 2.6 + 3)) * (1 - bel)
    eye = sum(np.exp(-(((q[:, 1] + .06) / .026) ** 2 + ((q[:, 2] - .022) / .017) ** 2)) * (s * q[:, 0] > .035) for s in (1, -1)); mo = np.exp(-((q[:, 2] + .046 + .05 * np.sin(q[:, 1] * 22)) / .008) ** 2) * ss(.02, -.03, q[:, 1]) * (np.abs(q[:, 0]) > .008); nos = sum(np.exp(-(((q[:, 0] - s * .022) / .009) ** 2 + ((q[:, 1] + .25) / .013) ** 2 + ((q[:, 2] - .004) / .01) ** 2)) for s in (1, -1)); thr = np.clip(bel * ss(.5, .8, bar) * ss(.45, .1, p[:, 1]) + mo * .8 + nos * .8 + cr, 0, 1)
    setverts(b, v + n * (.011 * (ss(.5, .15, d) - .5) * (1 - bel) + .004 * (ss(.5, .15, d2) - .5) + .006 * bel * bar - .016 * mo - .016 * eye - .01 * cr)[:, None]); c = mix(col(pal[0]), col(pal[1]), ss(.2, .75, m * .5 + ii * .5)); c = mix(c, col(pal[2]), ss(.45, .1, d) * .35); c = mix(c, col(pal[0]), top * .45); c = mix(c, mix(col('8a5a34'), col('e0b070'), ss(-.6, .8, bar)), bel * .9); c = c * (.7 + .4 * ss(.5, .15, d))[:, None]; c = mix(c, col(LV[0]), thr); c = mix(c, col(LV[1]), ss(.7, 1, thr) * .7); c = mix(c, col('120706'), np.clip(eye, 0, 1)); paint(b, c, col(LV[0])[None] * (thr * .8)[:, None]); parts = []
    for s, k in ((1, 'L'), (-1, 'R')):
        e = ball(hd + [s * .068 * H, -.062 * H, .024 * H], .0195 * H, seg=14); w = verts(apply(e)) - hd - [s * .068 * H, -.062 * H, .024 * H]; r = np.abs(w[:, 1]); paint(e, mix(col('140604'), col('ffd23a'), ss(.003, .007, r)), col('ff9a1c')[None] * (ss(.003, .007, r) * .8)[:, None]); parts.append(tag(e, 'head'))
        parts.append(tag(plain(limb([hd + [s * .05 * H, .03, .055 * H], hd + [s * .085 * H, .13, .1 * H], hd + [s * .1 * H, .24, .1 * H], hd + [s * .085 * H, .33 if big else .28, .15 * H]], [.03 * H, .024 * H, .015 * H, .002], 10, 6), '1d1310', 'a8845c'), 'head')); parts.append(tag(plain(limb([hd + [s * .075 * H, .04, .0], hd + [s * .14 * H, .12, .02], hd + [s * .17 * H, .19, .05]], [.02 * H, .014 * H, .001], 8, 4), '1d1310', 'a8845c'), 'head'))
        for i in range(6): parts.append(tag(plain(limb([hd + [s * (.05 - .005 * i) * H, (-.09 - .026 * i) * H, -.032 * H], hd + [s * (.052 - .005 * i) * H, (-.093 - .026 * i) * H, (-.07 - .012 * (i == 4)) * H]], [.0075, .001], 6, 2), 'd8c8a0', 'f4ecd0'), 'head'))
        if big: webwing(parts, s, (.1, -.08, .82), (.36, .08, 1.02), (.62, -.12, 1.16), [(1.6, -.06, 1.1), (1.5, .4, .98), (1.18, .7, .88), (.74, .74, .8)], (.1, .3, .7), 'wing' + k, 'wing2' + k, pal[0], '8a3a22', 'ff7a28')
        else: webwing(parts, s, (.11, -.04, .82), (.28, .06, .98), (.46, -.06, 1.08), [(1.0, -.04, 1.06), (.94, .28, .94), (.66, .46, .84)], (.1, .24, .7), 'wing' + k, 'wing2' + k, pal[0], 'c0561f', 'ffa040')
        for nm, a0, kn, ft in (('arm', (.12, -.18, .66), (.17, -.12, .5), (.15, -.24, .4)), ('leg', (.12, .12, .62), (.19, .02, .44), (.16, .14, .3))):
            a0, kn, ft = (np.array([s * q_[0], q_[1], q_[2]]) for q_ in (a0, kn, ft)); o = limb([a0, kn, ft], [.062 if nm == 'leg' else .048, .042 if nm == 'leg' else .032, .024], 11, 6); w = verts(o); dd, i2 = cells(w * 26); setverts(o, w + norms(o) * (.007 * (ss(.5, .15, dd) - .5))[:, None]); paint(o, mix(col(pal[0]), col(pal[1]), fbm(w * 6) * .5 + i2 * .5) * (.7 + .4 * ss(.5, .15, dd))[:, None]); parts.append(tag(o, nm + k))
            for i in range(3): x = (i - 1) * .032; parts.append(tag(plain(limb([ft, ft + [x, -.05, -.012], ft + [x * 1.3, -.085, -.06]], [.019, .014, .001], 7, 4), pal[0], 'c8b48c'), nm + k))
    N = 24
    for i in range(N):
        t = i / (N - 1); y = float(hd[1]) + .14 + t * (1.38 if big else 1.1); z = float(np.interp(y, [hd[1], -.38, -.2, .05, .25, .5, .82, 1.12, 1.36], [hd[2] + .05, 1.0 if big else .96, .92, .87, .82, .74, .61, .53, .54])); L = (.12 if big else .085) * math.sin(math.pi * min(1, .25 + t * .8)) + .02; bn = 'head' if y < hd[1] + .15 else 'neck' if y < -.2 else 'body' if y < .28 else 'tail1' if y < .62 else 'tail2' if y < .98 else 'tail3'; parts.append(tag(plain(limb([(0, y, z - .03), (0, y + L * .5, z + L * .6), (0, y + L * 1.1, z + L * .85)], [.02, .013, .001], 7, 3), '1d1310', 'c8743c'), bn))
    for s in (1, -1): o = mesh_obj('fin', [(0, 1.2, .5), (s * .13, 1.42, .55), (s * .04, 1.62, .6), (0, 1.4, .53)], [(0, 1, 2, 3)]); mod(o, 'SUBSURF', subdivision_type='SIMPLE', levels=2); mod(o, 'SOLIDIFY', thickness=.012, offset=0); w = verts(o); paint(o, mix(col('2a1512'), col('c0561f'), fbm(w * 14)), col('ff6a18')[None] * (.2 * fbm(w * 9))[:, None]); parts.append(tag(o, 'tail3'))
    B = {'root': (None, (0, 0, .3), (0, 0, .5), 0), 'body': ('root', (0, .16, .7), (0, -.14, .74), .19), 'neck': ('body', nk[0], nk[1], .1), 'head': ('neck', tuple(hd + [0, .08, 0]), tuple(hd + [0, -.24 * H, -.04]), .1 * H), 'tail1': ('body', (0, .26, .7), (0, .56, .65), .11), 'tail2': ('tail1', (0, .58, .64), (0, .9, .55), .08), 'tail3': ('tail2', (0, .92, .54), (0, 1.34, .54), .07)}
    for s, k in ((1, 'L'), (-1, 'R')): B['wing' + k] = ('body', (s * .1, -.08, .82), (s * .36, .08, 1.02), 0) if big else ('body', (s * .11, -.04, .82), (s * .28, .06, .98), 0); B['wing2' + k] = ('wing' + k, (s * .62, -.12, 1.16), (s * 1., 0, 1.1), 0) if big else ('wing' + k, (s * .46, -.06, 1.08), (s * .8, 0, 1.04), 0); B['leg' + k] = ('body', (s * .12, .12, .62), (s * .19, .02, .44), 0); B['arm' + k] = ('body', (s * .12, -.18, .66), (s * .17, -.12, .5), 0)
    S, P2 = math.sin, 2 * math.pi; W = 2 if big else 4
    def flap(ph, a=1., base=.0):
        o = {}; w, w2 = S(ph), S(ph - 1.)
        for s, k in ((1, 'L'), (-1, 'R')): o['wing' + k] = dict(r=(.12 * a * S(ph + 1.5), -s * (base + .6 * a * w), 0)); o['wing2' + k] = dict(r=(0, -s * (.02 + .5 * a * w2), s * .12 * a * w2))
        return o
    def rest(o, ph, a=.12, up=0.):
        for i in (1, 2, 3): o['tail%d' % i] = dict(r=(up + .05 * S(ph - i), 0, a * S(ph * .5 - i * .8)))
        for k in 'LR': o['leg' + k] = dict(r=(.3 + .06 * S(ph + (k == 'L')), 0, 0)); o['arm' + k] = dict(r=(.25 + .06 * S(ph + 1), 0, 0))
        return o
    def idle(t): ph = t * P2 * W; o = rest(flap(ph), t * P2 * 2); o['root'] = dict(l=(0, 0, -.06 * S(ph - .4))); o['body'] = dict(r=(-.22, 0, 0)); o['neck'] = dict(r=(.1 + .06 * S(t * P2), 0, .12 * S(t * P2))); o['head'] = dict(r=(.14 + .05 * S(ph), 0, .16 * S(t * P2 + .7))); return o
    def jog(t): ph = t * P2; o = rest(flap(ph, 1.15), ph * 2, .1); o['root'] = dict(l=(0, 0, -.07 * S(ph - .4)), r=(.12, 0, 0)); o['neck'] = dict(r=(-.05 + .06 * S(ph), 0, 0)); o['head'] = dict(r=(-.08, 0, 0)); [o.update({q + k: dict(r=(.9, 0, 0))}) for q in ('leg', 'arm') for k in 'LR']; return o
    def attack(t):                                                                       # rears back with a chest full of fire, then throws its head forward
        w = ease(t, [(0, 0), (.38, 1), (.52, -1), (.72, -.85), (1, 0)]); u, d = max(0, w), max(0, -w); o = rest(flap(t * P2 * 2, .5, .35 * u - .25 * d), t * 6); o['root'] = dict(l=(0, .16 * u - .34 * d, .1 * u - .05 * d), r=(-.35 * u + .22 * d, 0, 0)); o['neck'] = dict(r=(-.6 * u + .45 * d, 0, 0)); o['head'] = dict(r=(.45 * u - .3 * d, 0, .06 * S(t * 60) * d)); [o.update({'arm' + k: dict(r=(-.5 * d - .2 * u, 0, 0))}) for k in 'LR']; return o
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = rest(flap(t * P2 * 2, .7), t * 8, .2); o['root'] = dict(l=(0, .15 * w, 0), r=(-.45 * w, .25 * w, .2 * w)); o['head'] = dict(r=(-.4 * w, 0, .3 * w)); return o
    def death(t): d = ease(t, [(0, 0), (.6, 1), (.7, .94), (1, 1)]); o = rest(flap(t * P2 * 3, max(0, 1 - 1.4 * t), -.35 * d), 1 + t, .2); o['root'] = dict(l=(0, 0, -.42 * d), r=(.12 * d, 1.1 * d, .5 * d)); o['neck'] = dict(r=(.5 * d, 0, .5 * d)); o['head'] = dict(r=(-.2 * d, 0, .2 * d)); return o
    return b, parts, B, None, {'Idle_Loop': (2.0, idle), 'Jog_Fwd_Loop': (.9 if big else .5, jog), 'Sword_Attack': (1.0, attack), 'Spell_Simple_Shoot': (1.0, attack), 'Hit_Chest': (.5, hit), 'Death01': (1.2, death)}, 'Ember drake' if big else 'Lava whelp', 10500 if big else 8500
def make_whelp(): return make_drake(False)

def make_scorchmane():                                                                   # the alpacas' king: a scorched fleece with the fire still in it, under a crown of horn
    hd = np.array([0, -.62, 1.5]); sh = [ball((0, .06, .8), (.235, .38, .22)), ball((0, -.2, .84), (.225, .2, .23)), ball((0, .34, .8), (.21, .16, .2)), limb([(0, -.24, .92), (0, -.42, 1.1), (0, -.52, 1.32), hd + [0, .06, -.02]], [.2, .165, .14, .115], 18, 8), ball(hd + [0, .03, .06], (.12, .13, .11)), ball(hd + [0, -.05, -.02], (.082, .11, .08)), limb([hd + [0, -.08, -.02], hd + [0, -.19, -.045], hd + [0, -.25, -.055]], [.066, .055, .042], 14, 4), ball(hd + [0, -.18, -.085], (.036, .06, .024)), ball((0, .52, .84), (.075, .1, .07))]
    for s in (1, -1): sh += [ball((s * .13, -.22, .7), (.1, .12, .17)), ball((s * .13, .32, .7), (.11, .14, .18))]
    b = fuse(sh, .0085, 3); v, n = verts(b), norms(b); p = v.copy(); q = p - hd; face = ss(-.05, -.09, q[:, 1]) * ss(.09, .05, np.abs(q[:, 2] + .03)) + 0; face = np.clip(face * (p[:, 2] > 1.3), 0, 1); d, ii = cells(p * 11); d2, i2 = cells(p * 24 + 4); f = fbm(p * 40, 2); curl = (ss(.62, .1, d) * .7 + ss(.6, .1, d2) * .4) * (1 - face); fire = ss(.5, .72, d) * (1 - face) * ss(.32, .6, fbm(p * 2.6 + 6)); eye = sum(np.exp(-(((q[:, 1] + .07) / .022) ** 2 + ((q[:, 2] - .012) / .016) ** 2)) * (s * q[:, 0] > .03) for s in (1, -1)); mo = np.exp(-((q[:, 2] + .068) / .006) ** 2) * ss(-.12, -.15, q[:, 1]); nos = sum(np.exp(-(((q[:, 0] - s * .02) / .008) ** 2 + ((q[:, 2] + .035) / .009) ** 2)) for s in (1, -1)) * (q[:, 1] < -.23)
    setverts(b, v + n * (.052 * curl + .008 * (f - .5) * (1 - face) - .012 * (eye + mo + nos))[:, None]); c = mix(col('17110f'), col('4d3a32'), ss(.1, .9, curl * .7 + ii * .3)); c = mix(c, col('8a6f5c'), ss(.6, 1, curl) * .35 * f); c = mix(c, mix(col('2a1c18'), col('6e4a3a'), fbm(p * 18)), face); c = mix(c, col('ff5a12'), fire * .9); c = mix(c, col('ffc860'), ss(.75, 1, fire) * .6); c = mix(c, col('0c0605'), np.clip(eye + mo + nos, 0, 1) * .9); paint(b, c, col('ff5a12')[None] * (fire * .75 + mo * .2)[:, None]); parts = []
    for s, k in ((1, 'L'), (-1, 'R')):
        e = ball(hd + [s * .07, -.072, .014], .0185, seg=14); w = verts(apply(e)) - hd - [s * .07, -.072, .014]; r = np.abs(w[:, 2]); paint(e, mix(col('140604'), col('ffb52a'), ss(.002, .006, r)), col('ff8a1c')[None] * (ss(.002, .006, r) * .8)[:, None]); parts.append(tag(e, 'head'))
        h = limb([hd + [s * .06, .03, .12], hd + [s * .17, .08, .2], hd + [s * .27, .1, .14], hd + [s * .28, .0, .03], hd + [s * .22, -.09, .02], hd + [s * .24, -.15, .09]], [.056, .052, .044, .033, .021, .003], 14, 8); w = verts(h); u = segdist2(w, hd + [s * .16, .0, .1]); rg = np.sin(np.arctan2(w[:, 2] - hd[2] - .1, w[:, 1] - hd[1]) * 16 + u * 60); setverts(h, w + norms(h) * (.004 * rg)[:, None]); paint(h, mix(col('241813'), col('a8845c'), fbm(w * 20) * .6 + .25 * rg + .1)); parts.append(tag(h, 'head')); parts.append(tag(plain(limb([hd + [s * .1, .05, .07], hd + [s * .19, .09, .06], hd + [s * .25, .12, .02]], [.03, .032, .004], 9, 4), '17110f', '4d3a32'), 'head'))
        for nm, y0, fr in (('fl', -.22, -1), ('bl', .32, 1)):
            a0, kn, an, ho = np.array([s * .14, y0, .66]), np.array([s * .145, y0 + (.02 if fr < 0 else -.03), .4]), np.array([s * .14, y0 + (.0 if fr < 0 else .06), .15]), np.array([s * .14, y0 - .02 + (0 if fr < 0 else .04), .04]); th = limb([a0, (a0 + kn) / 2, kn], [.115, .1, .07], 14, 6); w = verts(th); dd, _ = cells(w * 15); setverts(th, w + norms(th) * (.03 * ss(.6, .1, dd))[:, None]); fi = ss(.52, .72, dd) * ss(.4, .6, fbm(w * 4)); paint(th, mix(mix(col('17110f'), col('4d3a32'), ss(.7, .1, dd)), col('ff5a12'), fi), col('ff5a12')[None] * (fi * .6)[:, None]); parts.append(tag(th, nm + 'a' + k)); lo = limb([kn, (kn + an) / 2 + [0, .01, 0], an, ho], [.058, .04, .036, .042], 12, 6); parts.append(tag(plain(lo, '1d1412', '5c4234'), nm + 'b' + k))
            for x in (-.02, .02): o = ball(ho + [x, -.02, -.01], (.021, .045, .034), seg=12); w = verts(apply(o)); g_ = ss(.06, .02, w[:, 2]); paint(o, mix(col('1a100d'), col('ff7a28'), g_ * .6), col('ff5a12')[None] * (g_ * .5)[:, None]); parts.append(tag(o, nm + 'b' + k))
    for i in range(7): a = (i - 3) * .42; parts.append(shard(hd + [.085 * math.sin(a), .055 - .075 * math.cos(a), .125], (math.sin(a) * .5, -.15, 1), .15 - .02 * abs(i - 3), .021, 'head', '3a1410', 'ffb050', i, 'ff6a18', .7))
    rn = np.random.default_rng(3)
    for i in range(26): t = i / 25; y, z = -.5 + .75 * t + .04, float(np.interp(t, [0, .3, .5, 1], [1.62, 1.3, 1.1, 1.06])); L = .2 - .07 * t; dx = rn.uniform(-.05, .05); o = limb([(dx, y, z - .06), (dx * 1.6, y + L * .5, z + L * .35), (dx * 2.4 + .02 * math.sin(i), y + L, z + L * .3)], [.034, .024, .002], 8, 4); w = verts(o); u = ss(0, L, w[:, 1] - y); paint(o, mix(col('1c1310'), col('ff7a28'), u), col('ff5a12')[None] * (u * .7)[:, None]); parts.append(tag(o, 'head' if t < .12 else 'neck' if t < .52 else 'body'))
    parts.append(tag(plain(limb([(0, .5, .86), (0, .64, .84), (0, .72, .74)], [.07, .075, .02], 12, 5), '17110f', '5a4236'), 'tail'))
    B = {'root': (None, (0, .05, .02), (0, .05, .3), 0), 'body': ('root', (0, .34, .8), (0, -.18, .84), .26), 'neck': ('body', (0, -.26, .96), (0, -.5, 1.3), .15), 'head': ('neck', tuple(hd + [0, .06, -.02]), tuple(hd + [0, -.24, -.05]), .13), 'tail': ('body', (0, .5, .85), (0, .7, .76), 0)}
    for s, k in ((1, 'L'), (-1, 'R')):
        for nm, y0, dy in (('fl', -.22, .02), ('bl', .32, -.03)): B[nm + 'a' + k] = ('body', (s * .14, y0, .66), (s * .145, y0 + dy, .4), 0); B[nm + 'b' + k] = (nm + 'a' + k, (s * .145, y0 + dy, .4), (s * .14, y0, .06), 0)
    S, P2 = math.sin, 2 * math.pi
    def leg(o, nm, a, l): o[nm[:2] + 'a' + nm[2]] = dict(r=(a, 0, 0)); o[nm[:2] + 'b' + nm[2]] = dict(r=(l, 0, 0))
    def idle(t): w = S(t * P2); o = {'body': dict(l=(0, 0, -.008 + .008 * w)), 'neck': dict(r=(.04 * w, 0, .08 * S(t * P2 + 1))), 'head': dict(r=(.05 * S(t * P2 * 2), 0, .2 * ss(.3, .4, t) * ss(.75, .65, t))), 'tail': dict(r=(0, 0, .3 * S(t * P2 * 3)))}; [leg(o, q + k, 0, 0) for q in ('fl', 'bl') for k in 'LR']; return o
    def jog(t):
        o = {'root': dict(l=(0, 0, .06 * abs(S(t * P2)))), 'body': dict(r=(.05 * S(t * P2 * 2), 0, 0)), 'neck': dict(r=(.12 + .08 * S(t * P2 * 2 + 1), 0, 0)), 'head': dict(r=(-.1, 0, 0)), 'tail': dict(r=(-.3, 0, 0))}
        for q, ph in (('flL', 0), ('blR', .3), ('flR', math.pi), ('blL', math.pi + .3)): leg(o, q, .62 * S(t * P2 + ph), .9 * max(0, S(t * P2 + ph + 1.6)))
        return o
    def attack(t):                                                                       # rears, then comes down horns first
        w = ease(t, [(0, 0), (.36, 1), (.5, -1), (.68, -.8), (1, 0)]); u, d = max(0, w), max(0, -w); o = {'root': dict(l=(0, .12 * u - .46 * d, .0)), 'body': dict(r=(-.5 * u + .16 * d, 0, 0), l=(0, 0, .12 * u - .04 * d)), 'neck': dict(r=(-.15 * u + .85 * d, 0, 0)), 'head': dict(r=(.25 * u + .45 * d, 0, 0)), 'tail': dict(r=(-.5 * d, 0, 0))}
        for k in 'LR': leg(o, 'fl' + k, -.9 * u - .3 * d * (k == 'L') + .1 * d, 1.3 * u); leg(o, 'bl' + k, .5 * u + .35 * d, -.1 * u)
        return o
    def hit(t): w = math.exp(-t * 4) * S(t * 14); o = {'body': dict(l=(0, .1 * w, -.02 * abs(w)), r=(-.12 * w, .1 * w, 0)), 'neck': dict(r=(-.35 * w, 0, .3 * w)), 'head': dict(r=(-.2 * w, 0, .3 * w))}; [leg(o, q + k, .1 * w, .1 * abs(w)) for q in ('fl', 'bl') for k in 'LR']; return o
    def death(t):
        d = ease(t, [(0, 0), (.5, 1), (.62, .95), (.74, 1), (1, 1)]); o = {'root': dict(l=(0, 0, .2 * d), r=(0, 1.5 * d, .1 * d)), 'neck': dict(r=(.5 * d, 0, -.2 * d)), 'head': dict(r=(-.2 * d, .1 * d, 0)), 'tail': dict(r=(.3 * d, 0, 0))}
        for q, a, l in (('flL', -.4, .7), ('flR', -.15, .4), ('blL', .4, .5), ('blR', .15, .3)): leg(o, q, a * d, l * d)
        return o
    return b, parts, B, None, {'Idle_Loop': (3.0, idle), 'Jog_Fwd_Loop': (.62, jog), 'Sword_Attack': (1.0, attack), 'Hit_Chest': (.5, hit), 'Death01': (1.2, death)}, 'Scorchmane', 9500
def segdist2(w, a): return np.linalg.norm(w - np.asarray(a), axis=1)

# ------------------------------------------------------------------ build
hi, parts, bones, wt, clips, label, tris = globals()['make_' + WHAT]()
for pt in parts: apply(pt)
def dup(o): c = o.copy(); c.data = o.data.copy(); sc.collection.objects.link(c); return c
def ntri(o): return sum(len(f.vertices) - 2 for f in o.data.polygons)
lowb = dup(hi); lp = [dup(q) for q in parts]; NEW = WHAT in ('viper', 'matriarch', 'spider', 'birb', 'tar', 'sandwasp', 'sandqueen', 'prickle', 'bat', 'raptor', 'gulper', 'glub', 'squidle', 'scolitex', 'oculi', 'xblob', 'drake', 'whelp', 'scorchmane'); WASP = WHAT in ('wasp', 'sandwasp', 'sandqueen'); pn = sum(ntri(q) for q in lp); kp = sum(ntri(q) for q in lp if q.get('keep')); tris -= kp; pn -= kp; room = {'spider': .6, 'birb': .5, 'raptor': .5, 'bat': .45, 'tar': .4, 'sandwasp': .6, 'sandqueen': .6, 'prickle': .3, 'gulper': .4, 'glub': .5, 'squidle': .5, 'scolitex': .6, 'oculi': .6, 'xblob': .3, 'drake': .6, 'whelp': .6, 'scorchmane': .5}.get(WHAT, .28) * tris;
if NEW:
    if pn > room:
        for q in lp:
            if ntri(q) > 24 and not q.get('keep'): mod(q, 'DECIMATE', ratio=max(.06 if WHAT in ('scolitex', 'oculi', 'gulper') else .16, room / pn))
    mod(lowb, 'DECIMATE', ratio=min(1, max(.3 * tris, tris + kp - sum(ntri(q) for q in lp)) / ntri(lowb)))
else: mod(lowb, 'DECIMATE', ratio=min(1, (tris - sum(len(q.data.polygons) * 2 for q in parts) * .8) / (len(lowb.data.polygons) * 2)))
# skin weights before joining
def segdist(p, a, b): a, b = np.array(a), np.array(b); t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1); return np.linalg.norm(p - (a + t[:, None] * (b - a)), axis=1)
def skin(o, W):
    names = list(W); M = np.stack([W[k] for k in names], 1); M = M / (M.sum(1, keepdims=True) + 1e-12); M = np.where(M < .04, 0, M); keep = np.sort(M, 1)[:, -4:-3] if M.shape[1] > 4 else 0; M = np.where(M < keep, 0, M); M /= M.sum(1, keepdims=True) + 1e-9
    for j, k in enumerate(names):
        g = o.vertex_groups.new(name=k)
        for i in np.nonzero(M[:, j] > 0)[0]: g.add([int(i)], float(M[i, j]), 'REPLACE')
p = verts(lowb)
if wt: W = wt(p)
else:
    W = {}
    for k, (par, a, bb, r) in bones.items():
        if r: W[k] = np.exp(-np.maximum(0, segdist(p, a, bb) / r) ** 2 * 2.2) + 1e-9 * np.exp(-segdist(p, a, bb))
        if r and k[-1] in 'LR' : W[k] *= ss(-.02, .06, p[:, 0] * (1 if k[-1] == 'L' else -1))
skin(lowb, W)
for q in lp:
    if 'chain' in q.keys():
        i = q['chain']; z = verts(q)[:, 2]; k = [bones[c + str(i)] for c in 'abc']; h = [k[0][1][2], k[1][1][2], k[2][1][2]]; e1, e2 = ss(h[1] + .09, h[1] - .09, z), ss(h[2] + .08, h[2] - .08, z); skin(q, {f'a{i}': 1 - e1, f'b{i}': e1 * (1 - e2), f'c{i}': e1 * e2}); continue
    g = q.vertex_groups.new(name=q['bone']); g.add(range(len(q.data.vertices)), 1, 'REPLACE')
low = join([lowb] + lp, label); high = join([hi] + parts, 'high')
for o in (low, high): o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.update()
print('HIGH', len(high.data.polygons), 'LOW tris', sum(len(f.vertices) - 2 for f in low.data.polygons), flush=True)
for o in bpy.context.selected_objects: o.select_set(False)
low.select_set(True); bpy.context.view_layer.objects.active = low
while low.data.uv_layers: low.data.uv_layers.remove(low.data.uv_layers[0])
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.006); bpy.ops.object.mode_set(mode='OBJECT')
# bake (the game's creature shader lifts colour, so the paint itself stays muted, like the other mobs)
SAT, VAL = {'slime': (.8, .93), 'ooze': (.62, .8), 'toad': (.8, .82), 'wasp': (.78, .84), 'viper': (.8, 1.22), 'matriarch': (.82, 1.16), 'spider': (.75, 1.2), 'birb': (.78, 1.1), 'tar': (.7, 1.0), 'sandwasp': (.8, 1.05), 'sandqueen': (.8, 1.05), 'prickle': (.8, 1.12), 'bat': (.8, 1.2), 'raptor': (.8, 1.1), 'gulper': (.9, 1.1), 'glub': (.95, 1.1), 'squidle': (.95, 1.15), 'scolitex': (.9, 1.15), 'oculi': (.92, 1.12), 'xblob': (.9, 1.1), 'drake': (.92, 1.15), 'whelp': (.9, 1.1), 'scorchmane': (.92, 1.2)}[WHAT]
SZ = 1024; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6
hm = bpy.data.materials.new('hi'); hm.use_nodes = True; nt = hm.node_tree; em = nt.nodes.new('ShaderNodeEmission'); at = nt.nodes.new('ShaderNodeVertexColor'); nt.links.new(at.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], next(k for k in nt.nodes if k.type == 'OUTPUT_MATERIAL').inputs[0]); high.data.materials.clear(); high.data.materials.append(hm)
mat = bpy.data.materials.new(label); mat.use_nodes = True; nl = mat.node_tree; bs = next(k for k in nl.nodes if k.type == 'BSDF_PRINCIPLED'); low.data.materials.clear(); low.data.materials.append(mat); node = nl.nodes.new('ShaderNodeTexImage'); nl.nodes.active = node
high.select_set(True); bk = dict(use_selected_to_active=True, cage_extrusion=.03, max_ray_distance=.08, margin=12)
def bake(kind, nm, srgb, **k):
    im = bpy.data.images.new(nm, SZ, SZ, alpha=False); im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; node.image = im; bpy.ops.object.bake(type=kind, **bk, **k); a = np.empty(SZ * SZ * 4, np.float32); im.pixels.foreach_get(a); return im, a.reshape(-1, 4)
at.layer_name = 'Col'; ci, ca = bake('EMIT', 'col', True)
at.layer_name = 'Glow'; gi, ga = bake('EMIT', 'glow', True)
ni, _ = bake('NORMAL', 'nrm', False, normal_space='TANGENT')
sc.cycles.samples = 20
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.light_settings.distance = .35
_, ao = bake('AO', 'ao', False)
ca[:, :3] *= np.clip(.34 + .78 * ao[:, :1], 0, 1.05); lum = ca[:, :3] @ np.array([.3, .59, .11]); ca[:, :3] = (lum[:, None] + (ca[:, :3] - lum[:, None]) * SAT) * VAL; ci.pixels.foreach_set(ca.ravel()); ci.update()
for i, q in ((ci, 90), (ni, 90), (gi, 84)):
    i.filepath_raw = os.path.join(OUT, WHAT + '_' + i.name + '.jpg'); i.file_format = 'JPEG'; i.save(quality=q) if 'quality' in i.bl_rna.functions['save'].parameters else i.save()
def texnode(im): t = nl.nodes.new('ShaderNodeTexImage'); t.image = im; return t
nl.nodes.remove(node); nl.links.new(texnode(ci).outputs[0], bs.inputs['Base Color']); nm = nl.nodes.new('ShaderNodeNormalMap'); nl.links.new(texnode(ni).outputs[0], nm.inputs['Color']); nl.links.new(nm.outputs[0], bs.inputs['Normal'])
bs.inputs['Roughness'].default_value = {'slime': .46, 'ooze': .42, 'toad': .58, 'wasp': .55, 'viper': .42, 'matriarch': .4, 'spider': .72, 'birb': .78, 'tar': .36, 'sandwasp': .5, 'sandqueen': .48, 'prickle': .78, 'bat': .8, 'raptor': .66, 'gulper': .4, 'glub': .3, 'squidle': .42, 'scolitex': .42, 'oculi': .4, 'xblob': .3, 'drake': .5, 'whelp': .52, 'scorchmane': .82}[WHAT]; bs.inputs['Metallic'].default_value = 0
if ga[:, :3].max() > .02: nl.links.new(texnode(gi).outputs[0], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 1
bpy.data.objects.remove(high)
for a in list(low.data.color_attributes): low.data.color_attributes.remove(a)
if WASP: low = join([low] + wings(), label)
# rig
ad = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', ad); sc.collection.objects.link(rig)
for o in bpy.context.selected_objects: o.select_set(False)
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for k, (par, a, bb, r) in bones.items(): e = ad.edit_bones.new(k); e.head, e.tail = a, bb; e.parent = ad.edit_bones[par] if par else None
bpy.ops.object.mode_set(mode='OBJECT'); low.parent = rig; low.modifiers.new('a', 'ARMATURE').object = rig
rig.animation_data_create()
for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
for cn, (T, fn) in clips.items():                 # poses are given in body axes: x right, y back, z up
    act = bpy.data.actions.new(cn); rig.animation_data.action = act; n = round(T * 30); step = 1 if WASP else 2; fr = list(range(0, n, step)) + [n]
    for f in fr:
        P = fn(f / n)
        for pb in rig.pose.bones:
            d = P.get(pb.name, {}); B = pb.bone.matrix_local.to_3x3(); q = Euler(d.get('r', (0, 0, 0))).to_matrix(); s = d.get('s', (1, 1, 1))
            pb.rotation_quaternion = (B.inverted() @ q @ B).to_quaternion(); pb.location = B.inverted() @ Vector(d.get('l', (0, 0, 0))); L = B.inverted() @ Matrix.Diagonal(Vector(s)) @ B; pb.scale = (abs(L[0][0]), abs(L[1][1]), abs(L[2][2]))
            for path in ('location', 'rotation_quaternion', 'scale'): pb.keyframe_insert(path, frame=f)
    act.use_fake_user = True; tr = rig.animation_data.nla_tracks.new(); tr.name = cn; tr.strips.new(cn, 0, act); rig.animation_data.action = None; tr.mute = True
for pb in rig.pose.bones: pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0); pb.scale = (1, 1, 1)
def export(name):
    kw = dict(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_image_format='JPEG', export_jpeg_quality=88, export_yup=True, export_tangents=False, export_apply=False)
    ok = bpy.ops.export_scene.gltf.get_rna_type().properties.keys(); bpy.ops.export_scene.gltf(**{k: v for k, v in kw.items() if k in ok}); print('WROTE', name, os.path.getsize(kw['filepath']) // 1024, 'KB', flush=True)
export('tm_' + WHAT)
if PREVIEW:
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3.2; sun.rotation_euler = (.7, .3, -.6); sc.collection.objects.link(sun)
    wd.use_nodes = True; bg = next(k for k in wd.node_tree.nodes if k.type == 'BACKGROUND'); bg.inputs[0].default_value = (.5, .6, .7, 1); bg.inputs[1].default_value = .7
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 60; sc.cycles.samples = 12; sc.cycles.use_denoising = False; sc.render.resolution_x = sc.render.resolution_y = 400
    try: sc.view_settings.view_transform = 'Standard'
    except Exception: pass
    I0 = 'Idle_Loop' if NEW else None; SN = WHAT in ('viper', 'matriarch')
    shots = [(-.6, I0, .1), (-1.57 + 1.57, I0, .1), (-1.5, I0, .1), (-.8, 'Jog_Fwd_Loop', .45), (-.8, 'Sword_Attack', .36), (-.8, 'Sword_Attack', .52), (-.8, 'Hit_Chest', .15), (-.8, 'Death01', 1)]
    for i, (a, cn, t) in enumerate(shots):
        for tr in rig.animation_data.nla_tracks: tr.mute = tr.name != cn
        for pb in rig.pose.bones: pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0); pb.scale = (1, 1, 1)
        sc.frame_set(round(clips[cn][0] * 30 * t) if cn else 0); c = Vector((0, .9 if SN else .05, .42)); D = 5.4 if SN else 4.3 if WHAT == 'spider' else 3.7; cam.location = c + Vector((math.sin(a) * D, -math.cos(a) * D, 1.15)); cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(OUT, '%s_p%d.png' % (WHAT, i)); bpy.ops.render.render(write_still=True)
    for tr in rig.animation_data.nla_tracks: tr.mute = True
    sc.frame_set(0)
# phone copy: half the triangles, 512 px textures
for o in bpy.context.selected_objects: o.select_set(False)
m = low.modifiers.new('d', 'DECIMATE'); m.ratio = .5; bpy.context.view_layer.objects.active = low; bpy.ops.object.modifier_move_to_index(modifier='d', index=0); bpy.ops.object.modifier_apply(modifier='d')
for i in (ci, ni, gi): i.scale(512, 512)
export('tm_' + WHAT + '_lite')
