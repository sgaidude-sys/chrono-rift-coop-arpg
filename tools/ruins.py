"""Sculpts the ruins, rocks, cacti and bones of the Catacombs and the Badlands (mmo_ruins.js places and shades them).

    blender -b -P tools/ruins.py -- <out.glb> [preview.png] [only,these]

No textures: the game projects its scanned rock onto them. Vertex colour carries R = crevice shading, G = moss or dust,
B = what it is made of (0 stone, .2 bone, .4 wood, .6 cloth, .8 cactus, 1 spines, rope and iron).
"""
import os, sys
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'moonwell.py'), encoding='utf-8').read().split('# ---- the basin')[0]
exec(compile(src.replace('    w = fbm(v * 1.7 + 3, 3)', '    w = fbm(v * 1.7 + 3, 3)'), 'moonwell.py', 'exec'))
ONLY = A[2].split(',') if len(A) > 2 else None
P2 = 2 * math.pi

def mat_of(o, b):
    ca = o.data.color_attributes['Color']; c = np.empty(len(o.data.vertices) * 4); ca.data.foreach_get('color', c); c = c.reshape(-1, 4); c[:, 2] = b; ca.data.foreach_set('color', c.ravel()); return o
def sweep(path, rad, seg=20, up=(0, 0, 1), cap=True):
    """a tube along path (n,3); rad(u, a) -> radius for every ring point (vectorised over a)"""
    p = np.array(path, float); n = len(p); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; a = np.arange(seg) / seg * P2; rows = []
    x = np.cross(t[0], (0, 1, .01) if abs(t[0][2]) > .7 else up); x /= np.linalg.norm(x)
    for i in range(n):
        x = x - t[i] * (x @ t[i]); x /= np.linalg.norm(x); y = np.cross(t[i], x); r = rad(i / (n - 1), a); rows.append(p[i] + np.outer(np.cos(a) * r, x) + np.outer(np.sin(a) * r, y))
    V = np.concatenate(rows); F = [(j * seg + s, j * seg + (s + 1) % seg, (j + 1) * seg + (s + 1) % seg, (j + 1) * seg + s) for j in range(n - 1) for s in range(seg)]
    if cap: F += [tuple(range(seg))[::-1], tuple((n - 1) * seg + s for s in range(seg))]
    m = bpy.data.meshes.new('t'); m.from_pydata([tuple(q) for q in V], [], F); m.update(); o = bpy.data.objects.new('t', m); sc.collection.objects.link(o)
    b = bmesh.new(); b.from_mesh(m); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free(); m.update(); return o
def at(o, loc=(0, 0, 0), rot=(0, 0, 0)): o.location = loc; o.rotation_euler = rot; return o
def weather(o, seed, amt, voxel=.05, sm=2, fq=1.7):
    mod(o, 'REMESH', mode='VOXEL', voxel_size=voxel); mod(o, 'SMOOTH', factor=.5, iterations=sm); v = get(o); n = nor(o); q = v * fq + seed
    put(o, v + n * ((fbm(q, 4) - .5) * amt * 2.4 + (np.abs(fbm(q * 2.6 + 5, 3) - .5) - .12) * amt * 1.5)[:, None]); return o
def snap(o, z, slope, rag, seed):                                     # broken off: nothing above a ragged, slanting line
    v = get(o); top = z + v[:, 0] * slope + v[:, 1] * slope * .4 + (fbm(v * [1.9, 1.9, .01] + seed, 3) - .5) * rag * 2; v[:, 2] = np.minimum(v[:, 2], top); put(o, v); return o

# ---- fluted columns: a worn base, drums that no longer line up, a capital or a break
def column(i, h, broken, seed):
    r = np.random.default_rng(seed); L = [rock((1.35, 1.35, .5), seed, 5, .93, .055, .03)]; L[0].location = (0, 0, .1); z = .3; k = 0
    while z < h - .05:
        d = min(r.uniform(.85, 1.15), h - z); R0 = .47 - .05 * z / 4.3
        def rad(u, a, R0=R0, k=k, d=d):
            e = min(u, 1 - u) * d; f = .035 * np.abs(np.cos(a * 8)) ** .7; return (R0 - f) * (1 - .10 * (1 - min(1, e / .05)) ** 2) + (.07 * (1 - min(1, abs(u * d - .12) / .1)) if k == 0 else 0)
        n = 26; o = sweep([(0, 0, z + d * j / n) for j in range(n + 1)], rad, 64); at(o, (r.uniform(-.035, .035), r.uniform(-.035, .035), 0), (0, 0, r.uniform(0, 1))); L.append(o); z += d; k += 1
    if not broken:
        def cap(u, a): sq = 1 / np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a))); return (.42 + .26 * u ** 1.6) * (1 + (np.minimum(sq, 1.3) - 1) * ss(.25, .7, u)) * (1 + .05 * np.cos(a * 16) * (1 - ss(.6, .8, u)))
        L.append(sweep([(0, 0, z + .62 * j / 18) for j in range(19)], cap, 64))
    o = join(L); weather(o, seed, .016, .034, 1)
    if broken: snap(o, h - .3, .42, .16, seed)
    v = get(o)
    for _ in range(5):                                                # bites out of the shaft
        a = r.uniform(0, P2); c = np.array([math.cos(a) * .52, math.sin(a) * .52, r.uniform(.4, h)]); d = v - c; l = np.linalg.norm(d, axis=1); q = ss(.36, .05, l + (fbm(v * 5 + seed, 2) - .5) * .2); v[:, :2] *= (1 - .32 * q)[:, None]
    put(o, v); paint(o, .3); return finish(o, f'column{i}', 4600)
def fallen():
    L = []; r = np.random.default_rng(77)
    for k, (x, y, t) in enumerate([(-1.05, .1, .1), (.15, -.15, .35), (1.45, .35, -.3)]):
        o = sweep([(-.5 + j / 20, 0, 0) for j in range(21)], lambda u, a: (.45 - .035 * np.abs(np.cos(a * 8)) ** .7) * (1 - .1 * (1 - min(1, min(u, 1 - u) / .05)) ** 2), 64); at(o, (x, y, .3), (r.uniform(0, 3), 0, t)); L.append(o)
    for k in range(7): s = r.uniform(.18, .5); o = rock((s * 1.4, s, s), 400 + k, 9, .76, .05, .03); at(o, (r.uniform(-1.9, 2.1), r.uniform(-1, 1), s * .2), (r.uniform(-1, 1), r.uniform(-1, 1), 0)); L.append(o)
    o = join(L); weather(o, 9, .016, .036, 1); paint(o, .42); return finish(o, 'fallen', 4600)

# ---- masonry
def blocks(L, x0, x1, z, h, th, r, seed, miss=0):
    x = x0; k = 0
    while x < x1 - .15:
        w = min(r.uniform(.7, 1.35), x1 - x); w = x1 - x if x1 - x - w < .35 else w
        if r.random() >= miss: o = rock((w * .985, th * r.uniform(.9, 1.06), h * .985), seed + k * 7 + int(z * 31), 4, .95, .07, .028); at(o, (x + w / 2, r.uniform(-.04, .04), z + h / 2), (r.uniform(-.02, .02), r.uniform(-.015, .015), r.uniform(-.02, .02))); L.append(o)
        x += w; k += 1
def wall():
    r = np.random.default_rng(21); L = []; z = -.3; W = 6.4
    for c in range(8):
        h = r.uniform(.5, .66); top = c / 7; a, b = -W / 2 + max(0, top - .35) * 3.4 + r.uniform(0, .5), W / 2 - max(0, top - .55) * 2.2 - r.uniform(0, .5); blocks(L, a, b, z, h, 1.05 if c else 1.35, r, 500 + c * 50, .06 if c > 4 else 0); z += h
    for k in range(9): s = r.uniform(.3, .65); o = rock((s * 1.5, s, s), 900 + k, 8, .8, .06, .03); at(o, (r.uniform(-3.4, 3.4), r.choice([-1, 1]) * r.uniform(.9, 1.8), s * .2), (r.uniform(-.5, .5), r.uniform(-.5, .5), r.uniform(0, 6))); L.append(o)
    o = join(L); paint(o, .38); return finish(o, 'wall', 8200)
def arch():
    r = np.random.default_rng(33); L = []; W = 2.35; sp = 4.3
    for s in (-1, 1):
        z = -.4; o = rock((2, 1.9, .9), 600 + s, 5, .92, .07, .03); at(o, (s * (W + .55), 0, .05)); L.append(o); z = .45
        while z < sp: h = r.uniform(.6, .85); o = rock((1.2, 1.2, h), int(610 + s * 40 + z * 13), 4, .95, .065, .028); at(o, (s * (W + .55) + r.uniform(-.03, .03), r.uniform(-.03, .03), z + h / 2), (0, 0, r.uniform(-.03, .03))); L.append(o); z += h
        o = rock((1.55, 1.5, .34), 640 + s, 4, .95, .06, .02); at(o, (s * (W + .5), 0, z + .12)); L.append(o); z0 = z + .28
        # a pointed arch: each half swings on a centre beyond the other pier
        RR = W * 2.15; cx = s * (W - RR); N = 8
        for k in range(N):
            if s > 0 and k > 4: break                                 # the right half has come down
            a = (k + .5) / N * math.acos((RR - W) / RR); x = cx + s * math.cos(a) * (RR + .45); q = z0 + math.sin(a) * (RR + .45); o = rock((1.0, 1.02, RR * math.acos((RR - W) / RR) / N * 1.12), 660 + k + s * 20, 4, .95, .06, .026); at(o, (x, r.uniform(-.03, .03), q), (0, -s * a, 0)); L.append(o)
        for k in range(3 if s > 0 else 5): o = rock((r.uniform(.8, 1.3), 1.05, .55), 700 + k + s * 9, 5, .93, .07, .03); at(o, (s * (W + .75 + r.uniform(-.1, .1)), 0, z0 + .3 + k * .54), (0, 0, r.uniform(-.06, .06))); L.append(o)
    for k in range(10): s = r.uniform(.4, .9); o = rock((s * 1.4, s, s), 740 + k, 8, .8, .065, .03); at(o, (r.uniform(.2, 3.8), r.uniform(-1.9, 1.9), s * .2), (r.uniform(-.5, .5), r.uniform(-.5, .5), r.uniform(0, 6))); L.append(o)
    o = join(L); paint(o, .4); return finish(o, 'arch', 11500)
def grave(i, seed):
    r = np.random.default_rng(seed); L = []
    if i < 2:
        o = rock((.92, .24, 1.7), seed, 4, .95, .032, .02); v = get(o); v[:, 2] += .55; x = v[:, 0]; top = (1.05 + np.sqrt(np.maximum(0, .2 - x * x)) * .8) if i == 0 else 1.45 - np.abs(x) * .75; v[:, 2] = np.minimum(v[:, 2], top)
        f = (v[:, 1] < -.05); d = np.maximum(np.abs(x) - .3, np.abs(v[:, 2] - .72) - .3); v[:, 1] += .035 * ss(.02, -.02, d) * f; put(o, v); at(o, (0, .55, 0), (-.1, .05, .06))
    else:                                                             # a stone cross, one arm gone
        o = join([rock((.3, .24, 2.3), seed, 4, .94, .032, .02), at(rock((.75, .23, .28), seed + 1, 4, .94, .032, .02), (.22, 0, .62))]); at(o, (0, .55, .62), (-.07, -.1, .1))
    L += [o, at(rock((1.15, .5, .34), seed + 3, 5, .92, .04, .025), (0, .55, .04))]
    m = rock((1.05, 2.0, .55), seed + 5, 10, .78, .05, .05); at(m, (0, -.6, -.04)); L.append(m); o = join(L); paint(o, .5); return finish(o, f'grave{i}', 1500)
def brazier():
    a = np.arange(1)
    def rad(u, a): return np.interp(u, [0, .08, .12, .2, .5, .62, .7, .92, 1], [.62, .62, .44, .36, .30, .40, .62, .95, .93]) * (1 + .03 * np.cos(a * 8))
    o = sweep([(0, 0, 1.55 * j / 60) for j in range(61)], rad, 56); v = get(o); d = np.hypot(v[:, 0], v[:, 1]); put(o, v); weather(o, 5, .014, .03, 1); v = get(o); d = np.hypot(v[:, 0], v[:, 1]); v[:, 2] = np.where((v[:, 2] > 1.2) & (d < .8), np.minimum(v[:, 2], 1.22 + d * .2), v[:, 2]); put(o, v); paint(o, .2); return finish(o, 'brazier', 2200)

# ---- wind-cut sandstone: soft beds eaten back, hard ones left standing proud
def bed(z, seed, k=1.): return (fbm(np.stack([z * 1.5 * k, z * 0 + seed, z * 0], 1), 3) - .5) * 2
def hoodoo(i, h, r0, seed):
    r = np.random.default_rng(seed); n = 90
    def rad(u, a): z = u * h; return r0 * (1.25 - .62 * u ** .8 + .5 * ss(.8, .9, u) * (1 - .55 * ss(.95, 1, u))) * (1 + .13 * np.cos(a * 2 + seed) + .08 * np.cos(a * 3 + z * .6)) + 0 * a
    o = sweep([(.35 * math.sin(j / n * 3 + seed), .3 * math.sin(j / n * 2.3 + seed * 2), -.6 + (h + .6) * j / n) for j in range(n + 1)], rad, 72); L = [o]
    for k in range(5): a = r.uniform(0, P2); s = r.uniform(.7, 1.5); q = rock((s * 1.5, s * 1.2, s), seed + k, 9, .78, .09, .05); at(q, (math.cos(a) * r0 * 1.6, math.sin(a) * r0 * 1.6, s * .2), (r.uniform(-.4, .4), r.uniform(-.4, .4), a)); L.append(q)
    o = join(L); weather(o, seed, .16, .085, 1, .55); v = get(o); c = np.stack([.35 * np.sin(v[:, 2] / h * 3 + seed), .3 * np.sin(v[:, 2] / h * 2.3 + seed * 2)], 1); d = v[:, :2] - c; g = bed(v[:, 2] + (fbm(v * .5, 2) - .5) * .5, seed) * .20 + np.round(bed(v[:, 2], seed + 3, 2.2) * 3) / 3 * .07; v[:, :2] = c + d * (1 + g)[:, None]
    n_ = nor(o); crack = np.abs(fbm(v * [.8, .8, .12] + seed, 2) - .5); v -= n_ * (ss(.035, .0, crack) * .16)[:, None]; put(o, v); paint(o, .12); return finish(o, f'hoodoo{i}', 6200)
def mesa(i, R0, H, seed):
    r = np.random.default_rng(seed); n = 64; seg = 150
    lob = [(k, r.uniform(0, P2), r.uniform(.05, .16) / (k ** .4)) for k in (2, 3, 4, 5, 7)]
    def rad(u, a):
        w = sum(q * np.cos(a * k + p) for k, p, q in lob); tt = (a * 9 / P2 + .28 * np.sin(a * 2 + seed) + .2 * np.sin(a * 5 + seed * 2)); but = 1 - (2 * np.abs(tt - np.floor(tt) - .5)) ** 5; return R0 * (1 + w) * (1.12 - .42 * ss(0, .42, u) - .10 * u) * (.93 + .09 * but * ss(.3, .5, u)) * (1 if u < .985 else .9)
    o = sweep([(0, 0, -1.5 + (H + 1.5) * j / n) for j in range(n + 1)], rad, seg); L = [o]
    for k in range(12): a = r.uniform(0, P2); s = r.uniform(.9, 2.3); q = rock((s * 1.5, s * 1.2, s), seed + k, 9, .78, .16, .06); at(q, (math.cos(a) * R0 * 1.06, math.sin(a) * R0 * 1.06, s * .15), (r.uniform(-.4, .4), r.uniform(-.4, .4), a)); L.append(q)
    o = join(L); weather(o, seed, .30, .15, 0, .30); v = get(o); z = v[:, 2] + (fbm(v * .25, 2) - .5) * .8; k = ss(H * .25, H * .42, z); q_ = z * .95 + seed; f_ = q_ - np.floor(q_); g = ((np.floor(q_) * 7.13 % 1 - .5) * .085 + ss(.0, .16, f_) * .03 - f_ * .05 + bed(z, seed + 4, 2.4) * .014) * k; edge = ss(H * .8, H * .98, v[:, 2]); v[:, :2] *= (1 + g)[:, None]
    n_ = nor(o); side = 1 - np.abs(n_[:, 2]); crack = np.abs(fbm(v * [.34, .34, .05] + seed, 2) - .5); v -= n_ * (ss(.04, 0, crack) * .7 * side * k)[:, None]; v[:, 2] += (fbm(v * [.3, .3, 0] + 3, 3) - .5) * 1.3 * ss(H * .8, H, v[:, 2]); put(o, v); paint(o, .1); return finish(o, f'mesa{i}', 17000)

# ---- bone, wood and hide: Skullcrusher's camp
def tusk():
    n = 60; pts = [(2.6 * math.sin(u * 2.35) - 0, .25 * u * u, 8.2 * math.sin(u * 1.45) - .7 + .0 * u) for u in [j / n for j in range(n + 1)]]
    def rad(u, a): return (.62 * (1 - u) ** .62 + .03) * (1 + .03 * np.cos(a * 5 + u * 6)) * (1 + .05 * math.sin(u * 40) * (1 - u))
    o = sweep(pts, rad, 34); v = get(o); n_ = nor(o); put(o, v + n_ * ((np.abs(fbm(v * [2.2, 2.2, .35] + 4, 3) - .5) - .1) * .16)[:, None]); L = [o]
    for k in range(6): a = k * 1.05; o2 = rock((1.0, .8, .75), 820 + k, 8, .8, .06, .03); at(o2, (math.cos(a) * .85, math.sin(a) * .8, .08), (0, 0, a)); L.append(o2)
    for q in L: paint(q, .1); mat_of(q, .2 if q is o else 0)
    return finish(join(L), 'tusk', 3600)
def rope(z, R0, turns, seed, c=(0, 0)):
    n = turns * 26; return mat_of(tint0(sweep([(c[0] + math.cos(j / 26 * P2) * R0, c[1] + math.sin(j / 26 * P2) * R0, z + j / 26 * .062) for j in range(n)], lambda u, a: .034 + 0 * a, 6)), 1.)
def tint0(o, g=0.): paint(o, 0); return o
def log(h, r0, seed, tip=.7):
    r = np.random.default_rng(seed); n = 34; b = r.uniform(-.12, .12, 4)
    def rad(u, a): return r0 * (1 - .18 * u) * (1 + .05 * np.cos(a * 3 + seed) + .035 * np.cos(a * 11 + u * 5)) * (1 - ss(1 - tip / h, 1, u) * .95) + 0 * a
    o = sweep([(b[0] * math.sin(u * 3 + b[1] * 9), b[2] * math.sin(u * 2.4 + b[3] * 9), -.5 + (h + .5) * u) for u in [j / n for j in range(n + 1)]], rad, 26); v = get(o); n_ = nor(o); put(o, v + n_ * ((np.abs(fbm(v * [7, 7, .8] + seed, 3) - .5) - .1) * .10)[:, None]); return o
def palisade():
    r = np.random.default_rng(5); L = []; W = []
    for k in range(9): o = log(r.uniform(3.2, 4.6), r.uniform(.2, .29), 30 + k); at(o, (-2.05 + k * .51, r.uniform(-.1, .1), 0), (r.uniform(-.09, .05), r.uniform(-.06, .06), r.uniform(0, 6))); paint(o, .1); mat_of(o, .4); L.append(o)
    for z, t in ((1.0, .03), (2.35, -.04)): o = log(5.0, .13, 60 + int(z), .2); at(o, (-2.4, -.34, z), (0, math.pi / 2 + t, 0)); paint(o, .1); mat_of(o, .4); L.append(o)
    for k in range(9):
        for z in (1.0, 2.35): o = sweep([(-2.05 + k * .51 + math.cos(j / 14 * P2) * .30, -.10 + math.sin(j / 14 * P2) * .40, z + .05 * math.sin(j / 14 * P2 * 2) + j * .002) for j in range(29)], lambda u, a: .03 + 0 * a, 5); paint(o, 0); mat_of(o, 1.); L.append(o)
    return finish(join(L), 'palisade', 6800)
def beast(s=1.):
    """the skull of something that used to pull carts: long face, heavy brow, two swept horns"""
    n = 40
    def rad(u, a): w = np.interp(u, [0, .1, .3, .42, .62, .85, .95, 1], [.18, .36, .46, .42, .24, .21, .16, .04]); return w * (1 + .25 * np.cos(a * 2) * ss(.3, .7, u)) * (1 - .22 * ss(.2, .8, np.sin(a)) * ss(.45, .7, u))
    o = sweep([(0, -1.45 * j / n, .12 * math.sin(j / n * 3)) for j in range(n + 1)], rad, 40); mod(o, 'REMESH', mode='VOXEL', voxel_size=.03); v = get(o)
    for sx in (-1, 1):                                                # eye sockets and nostrils
        for c, q, k in (((sx * .36, -.52, .16), .17, .20), ((sx * .09, -1.28, .14), .08, .12)): d = v - np.array(c); l = np.linalg.norm(d, axis=1); v -= np.array([sx * .8, 0, .6]) * (ss(q, q * .3, l) * k)[:, None]
    n_ = nor(o); put(o, v + n_ * ((fbm(v * 6, 3) - .5) * .05)[:, None]); paint(o, .12); mat_of(o, .2); L = [o]
    for sx in (-1, 1):
        h = sweep([(sx * (.3 + 1.25 * math.sin(u * 1.9)), -.25 - .3 * u, .12 + 1.35 * u ** 1.8) for u in [j / 30 for j in range(31)]], lambda u, a: (.15 * (1 - u) ** .7 + .012) * (1 + .06 * math.sin(u * 46)) + 0 * a, 18); paint(h, .1); mat_of(h, .2); L.append(h)
        for k in range(7): t = sweep([(sx * (.13 - k * .004), -1.3 + k * .085, -.14 - j * .022) for j in range(5)], lambda u, a: .032 * (1 - u * .8) + 0 * a, 6); paint(t, 0); mat_of(t, .2); L.append(t)
    o = join(L); o.scale = (s, s, s); act(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return o
def cloth(w, h, seed, x=0, y=0, z=0):
    nx, nz = 22, 40; V = []; F = []; r = np.random.default_rng(seed); cut = [h * r.uniform(.66, 1) * (1 - .16 * abs(i - nx / 2) / nx) for i in range(nx + 1)]
    for j in range(nz + 1):
        for i in range(nx + 1): u = i / nx - .5; q = j / nz; d = q * cut[i]; V.append((x + u * w * (1 - .12 * q), y - .07 * math.sin(u * 13 + seed) * (.3 + q) - .12 * math.sin(q * 3), z - d))
    for j in range(nz):
        for i in range(nx):
            if math.sin(i * 2.3 + seed) * math.sin(j * 1.1 + seed) > .965: continue
            k = j * (nx + 1) + i; F.append((k, k + 1, k + nx + 2, k + nx + 1))
    m = bpy.data.meshes.new('c'); m.from_pydata(V, [], F); m.update(); o = bpy.data.objects.new('c', m); sc.collection.objects.link(o); mod(o, 'SOLIDIFY', thickness=.02); paint(o, .1); return mat_of(o, .6)
def totem():
    L = []; o = log(6.4, .24, 71, .3); paint(o, .1); mat_of(o, .4); L.append(o); o = log(2.9, .11, 73, .15); at(o, (-1.45, -.2, 4.35), (0, math.pi / 2, 0)); paint(o, .1); mat_of(o, .4); L.append(o)
    L.append(at(beast(1.15), (0, -.18, 5.15), (.32, 0, 0))); L.append(cloth(1.9, 3.0, 3, 0, -.36, 4.32)); L.append(rope(4.18, .31, 6, 1)); L.append(rope(5.0, .27, 5, 2))
    for k in range(7): a = k * .9; o = rock((.8, .6, .6), 860 + k, 8, .8, .06, .03); at(o, (math.cos(a) * .6, math.sin(a) * .6, .05), (0, 0, a)); paint(o, .1); L.append(o)
    for k in range(4): b = sweep([(-1.15 + k * .74 + .02 * j, -.33, 4.2 - j * .11) for j in range(8)], lambda u, a: .035 + .035 * abs(u - .5) + 0 * a, 8); paint(b, 0); mat_of(b, .2); L.append(b)
    return finish(join(L), 'totem', 7600)
def ribs():
    L = []; n = 11
    sp = [(0, -1.9 + 3.8 * k / 40, .55 + .32 * math.sin(k / 40 * 3)) for k in range(41)]; L.append(sweep(sp, lambda u, a: (.10 + .045 * abs(math.sin(u * 41))) * (1 - .4 * u) * (1 + .5 * np.maximum(0, np.cos(a * 1 + 1.57)) ** 4) + 0 * a, 14))
    for k in range(n):
        u = k / (n - 1); y = -1.4 + 2.7 * u; q = math.sin(.5 + u * 2.3); H = .55 + .32 * math.sin((y + 1.9) / 3.8 * 3)
        for s in (-1, 1):
            if (k, s) in ((3, 1), (8, -1)): continue
            e = 1. if (k * 3 + s) % 5 else .62; L.append(sweep([(s * 1.0 * q * math.sin(t * 2.5) , y + .22 * t, H + .28 * q * math.sin(t * 2.2) - 1.35 * q * t ** 1.7) for t in [j / 22 * e for j in range(23)]], lambda t, a: .058 * (1 - .45 * t) + 0 * a, 9))
    o = join(L); v = get(o); n_ = nor(o); put(o, v + n_ * ((fbm(v * 8, 3) - .5) * .04)[:, None]); paint(o, .15); mat_of(o, .2); b = at(beast(.62), (0, -2.35, .30), (.15, .28, .25)); return finish(join([o, b]), 'ribs', 5200)

# ---- saguaro: pleated flesh, spines along every rib, corky scars low down
def saguaro(i, h, arms, seed):
    r = np.random.default_rng(seed); L = []
    def limb(pts, r0, nr=13):
        p = np.array(pts); n = len(p)
        def rad(u, a): dome = math.sqrt(max(0, 1 - max(0, (u - (1 - r0 / LEN)) / (r0 / LEN)) ** 2)); return r0 * (.80 + .22 * math.sin(min(1, u * 1.4 + .25) * 2.2)) * (max(.05, dome)) * (1 - .17 * (1 - np.abs(np.cos(a * nr / 2)) ** .6))
        LEN = np.linalg.norm(np.diff(p, axis=0), axis=1).sum(); o = sweep(p, rad, nr * 4); v = get(o); s = nr * 4; ao = np.abs(np.cos(np.tile(np.arange(s) / s * P2, n) * nr / 2)) ** .5; paint(o, 0); ca = o.data.color_attributes['Color']; c = np.empty(len(v) * 4); ca.data.foreach_get('color', c); c = c.reshape(-1, 4); c[:, 0] = .25 + .75 * ao; c[:, 1] = ss(1.0, .1, v[:, 2] + (fbm(v * 3, 3) - .5) * 1.3) if r0 > .3 else 0; c[:, 2] = .8; ca.data.foreach_set('color', c.ravel()); L.append(o)
        V = []; F = []; nn = nor(o); rows = v.reshape(n, s, 3); nr_ = nn.reshape(n, s, 3); step = max(1, int(.22 / (LEN / n)))
        for j in range(2, n - 1, step):
            for k in range(nr):
                q = rows[j, k * 4]; m = nr_[j, k * 4]
                for e in range(3): d = m * .9 + r.normal(size=3) * .55; d /= np.linalg.norm(d); w = np.cross(d, r.normal(size=3)); w /= np.linalg.norm(w); b = len(V); V += [tuple(q - w * .005), tuple(q + w * .005), tuple(q + d * r.uniform(.07, .13))]; F.append((b, b + 1, b + 2))
        m = bpy.data.meshes.new('s'); m.from_pydata(V, [], F); m.update(); q = bpy.data.objects.new('s', m); sc.collection.objects.link(q); ca = m.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.tile([1, 0, 1, 1], len(V)).astype(float)); m.color_attributes.active_color_index = 0; L.append(q)
    N = 26; limb([(.06 * math.sin(u * 3 + seed), .05 * math.sin(u * 2 + seed), -.3 + (h + .3) * u) for u in [j / N for j in range(N + 1)]], .36)
    for a, z, out, up, r0 in arms:
        pts = []
        for j in range(19): u = j / 18; b = min(1, u / .45); g = b * math.pi / 2; x = .2 + out * math.sin(g); q = z + out * .8 * (1 - math.cos(g)) + max(0, u - .45) / .55 * up; pts.append((math.cos(a) * x, math.sin(a) * x, q))
        limb(pts, r0)
    act(L[0]); o = join(L); o.name = o.data.name = f'saguaro{i}'
    for p in o.data.polygons: p.use_smooth = True
    return o

ALL = {'column0': lambda: column(0, 3.5, True, 11), 'column1': lambda: column(1, 2.0, True, 15), 'column2': lambda: column(2, 3.9, False, 19), 'fallen': fallen, 'wall': wall, 'arch': arch,
       'grave0': lambda: grave(0, 41), 'grave1': lambda: grave(1, 47), 'grave2': lambda: grave(2, 53), 'brazier': brazier,
       'hoodoo0': lambda: hoodoo(0, 8.4, 1.25, 3), 'hoodoo1': lambda: hoodoo(1, 6.2, 1.45, 8), 'hoodoo2': lambda: hoodoo(2, 10., 1.5, 14), 'mesa0': lambda: mesa(0, 7.4, 8.4, 5), 'mesa1': lambda: mesa(1, 6.6, 6.6, 12),
       'tusk': tusk, 'palisade': palisade, 'totem': totem, 'ribs': ribs,
       'saguaro0': lambda: saguaro(0, 3.6, [(.3, 1.3, .75, 1.15, .23), (3.3, 1.75, .68, .8, .21)], 2), 'saguaro1': lambda: saguaro(1, 2.7, [(2.2, 1.15, .62, .8, .2)], 6), 'saguaro2': lambda: saguaro(2, 4.3, [(.9, 1.5, .8, 1.5, .24), (3.9, 2.0, .7, 1.2, .22), (5.4, 1.2, .72, .6, .2)], 9)}
for k, f in ALL.items():
    if ONLY and k not in ONLY: continue
    OUT.append(f())
for o in OUT: print(o.name, 'tris', sum(len(p.vertices) - 2 for p in o.data.polygons), [round(x, 2) for x in o.dimensions])
if len(A) > 1 and A[1] != '-':                                        # contact sheet: vertex colours only
    m = bpy.data.materials.new('p'); m.use_nodes = True; N = m.node_tree.nodes; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); v = N.new('ShaderNodeVertexColor'); v.layer_name = 'Color'; s = N.new('ShaderNodeSeparateColor'); m.node_tree.links.new(v.outputs[0], s.inputs[0]); m.node_tree.links.new(s.outputs[0], b.inputs['Base Color'])
    x = 0; keep = []
    for o in OUT: o.data.materials.append(m); w = max(o.dimensions[:2]) + .8; keep.append(o.location.copy()); o.location = (x + w / 2, 0, 0); x += w
    s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.4; so = bpy.data.objects.new('s', s); so.rotation_euler = (.9, .25, .6); sc.collection.objects.link(so); sc.world = bpy.data.worlds.new('w'); sc.world.color = (.18, .19, .22)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = x; co = bpy.data.objects.new('c', c); co.location = (x / 2, -60, 22); co.rotation_euler = (math.radians(73), 0, 0); sc.collection.objects.link(co); sc.camera = co
    sc.render.resolution_x = 2000; sc.render.resolution_y = max(200, int(2000 * 12.5 / x)); sc.render.filepath = os.path.abspath(A[1]); sc.render.image_settings.file_format = 'PNG'; sc.render.engine = 'BLENDER_WORKBENCH' if False else sc.render.engine; bpy.ops.render.render(write_still=True)
    for o, k in zip(OUT, keep): o.location = k; o.data.materials.clear()
for o in bpy.context.selected_objects: o.select_set(False)
for o in OUT: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=A[0], export_format='GLB', use_selection=True, export_materials='NONE', export_animations=False, export_texcoords=False, export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
