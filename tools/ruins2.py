"""Sculpts the ice, rift crystal, obsidian and clockwork of Frostpeak, the Breach, Infernal and the Citadel (mmo_ruins.js places and shades them).

    blender -b -P tools/ruins2.py -- <out.glb> [preview.png|-] [only,these]       then: python tools/glb_pack.py in.glb public/assets/models/props/ruins2.glb

Same channels as tools/ruins.py, plus two more materials in B: .06 ice or crystal, .935 a lit channel.
"""
import os
_h = os.path.dirname(os.path.abspath(__file__)); _s = open(os.path.join(_h, 'ruins.py'), encoding='utf-8').read(); _a, _b = _s.split('\nALL = {')
exec(compile(_a, 'ruins.py', 'exec'))
def setc(o, r, g, b): ca = o.data.color_attributes.get('Color') or o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); n = len(o.data.vertices); c = np.ones((n, 4)); c[:, 0] = r; c[:, 1] = g; c[:, 2] = b; ca.data.foreach_set('color', c.ravel()); o.data.color_attributes.active_color_index = 0; return o
def mk(V, F): m = bpy.data.meshes.new('t'); m.from_pydata([tuple(q) for q in V], [], F); m.update(); o = bpy.data.objects.new('t', m); sc.collection.objects.link(o); return o
def prism(p, d, h, r, seed, n=6, tip=.26, snow=0.):                     # one crystal: uneven flat sides, a chisel point, chipped edges
    q = np.random.default_rng(seed); p, d = np.array(p, float), np.array(d, float); d /= np.linalg.norm(d); a = np.cross(d, [.31, .87, .2]); a /= np.linalg.norm(a); b = np.cross(d, a); an = np.sort((np.arange(n) + q.uniform(-.28, .28, n)) / n * P2); k = q.uniform(.78, 1.16, n); V = []; ap = p + d * h + (a * q.normal() + b * q.normal()) * r * .25
    for z, w in ((-.12, .9), (.35, 1.0), (1 - tip, .82)): V += [p + d * h * (z - (q.uniform(0, .1) if z > .5 else 0)) + (a * math.cos(t) + b * math.sin(t)) * r * w * k[i] for i, t in enumerate(an)]
    V.append(ap); F = [(j * n + i, j * n + (i + 1) % n, j * n + n + (i + 1) % n, j * n + n + i) for j in range(2) for i in range(n)] + [(2 * n + i, 2 * n + (i + 1) % n, 3 * n) for i in range(n)]; o = mk(V, F); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); mod(o, 'BEVEL', width=r * .055, segments=1); v = get(o); nn = nor(o); t = np.clip(((v - p) @ d) / h, 0, 1); return setc(o, .3 + .7 * t, ss(.35, .8, nn[:, 2]) * snow, .06)
def out(o, name, tris, sharp=True): o = finish(o, name, tris); return o
def cluster(i, seed, n, h, r, lean, name, snow=0., base=True, n6=6):
    q = np.random.default_rng(seed); L = [prism((0, 0, 0), (q.uniform(-.12, .12), q.uniform(-.12, .12), 1), h, r, seed, n6, .22, snow)]
    for k in range(n): a = k * 2.399 + q.uniform(-.3, .3); u = (k + 1) / n; L.append(prism((math.cos(a) * r * (.7 + u), math.sin(a) * r * (.7 + u), -.05), (math.cos(a) * lean * (.5 + u), math.sin(a) * lean * (.5 + u), 1), h * q.uniform(.34, .8) * (1.15 - .5 * u), r * q.uniform(.35, .72), seed + k + 1, n6, q.uniform(.2, .4), snow))
    if base:
        for k in range(5): a = k * 1.3 + seed; s = r * q.uniform(.9, 1.5); o = rock((s * 1.5, s * 1.2, s * .8), seed + 60 + k, 9, .78, s * .06, .05); at(o, (math.cos(a) * r * 1.5, math.sin(a) * r * 1.5, s * .12), (q.uniform(-.3, .3), q.uniform(-.3, .3), a)); paint(o, .55 if snow else .15); L.append(o)
    return out(join(L), name, 4200)
def ridge(i, seed, W):                                                   # sheets of ice pushed up against each other
    q = np.random.default_rng(seed); L = []
    for k in range(9):
        x = (k / 8 - .5) * W + q.uniform(-.2, .2); h = q.uniform(1.6, 3.4) * (1.1 - abs(k / 8 - .5)); o = rock((q.uniform(1.3, 2.2), q.uniform(.26, .5), h * 1.5), seed + k, 10, .80, .055, .02); at(o, (x, q.uniform(-.5, .5), h * .38), (q.uniform(-.55, .25), q.uniform(-.4, .4), q.uniform(-.5, .5))); mod(o, 'DECIMATE', ratio=.35); act(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); v = get(o); n = nor(o); setc(o, .35 + .65 * np.clip(v[:, 2] / 3, 0, 1), ss(.25, .7, n[:, 2] + (fbm(v * 2, 3) - .5) * .8), .06); L.append(o)
    for k in range(7): s = q.uniform(.4, .9); o = rock((s * 1.4, s, s * .7), seed + 40 + k, 9, .8, .05, .02); at(o, (q.uniform(-.5, .5) * W, q.uniform(.5, 1.2) * (1 if k % 2 else -1), s * .2), (q.uniform(-.4, .4), q.uniform(-.4, .4), k)); act(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); n = nor(o); setc(o, .6, ss(.2, .7, n[:, 2]), .06); L.append(o)
    return out(join(L), f'ridge{i}', 6200)
def crag(i, h, r0, seed, snow, name=None):                               # frost-split rock
    q = np.random.default_rng(seed); L = []
    for k in range(6): s = 1 - k * .1; a = k * 2.2; o = rock((r0 * q.uniform(1.0, 1.5) * s, r0 * q.uniform(.9, 1.3) * s, h * q.uniform(.55, 1.0) * (1 if k == 0 else .75)), seed + k, 12, .76, .09, .07, .35); at(o, (math.cos(a) * r0 * .55 * (k > 0), math.sin(a) * r0 * .55 * (k > 0), h * (.42 if k == 0 else .26)), (q.uniform(-.14, .14), q.uniform(-.14, .14), a)); L.append(o)
    o = join(L); weather(o, seed, .10, .10, 1, .9); v = get(o); n = nor(o); led = np.abs(fbm(v * [.6, .6, 2.6] + seed, 3) - .5); put(o, v - n * (ss(.06, 0, led) * .10)[:, None]); paint(o, snow); return out(o, name or f'crag{i}', 6500)
def monolith(i, h, seed):                                                # not made here: cast, not carved, with light running in its seams
    w, d = 1.25, .72; n = 60; seg = 48
    def rad(u, a): e = np.abs(np.cos(a)) ** 5 + np.abs(np.sin(a) / (d / w)) ** 5; R = w / e ** .2; tw = 1 - .42 * u ** 1.4 + .10 * math.sin(u * 5 + seed); ring = 1 - .07 * (1 if abs((u * 5 + .5) % 1 - .5) < .05 else 0); return R * tw * ring * (1 if u < .985 else .86)
    o = sweep([(.30 * math.sin(u * 1.7 + seed) * u, 0, -.6 + (h + .6) * u) for u in [j / n for j in range(n + 1)]], rad, seg); mod(o, 'SUBSURF', levels=1, subdivision_type='SIMPLE'); v = get(o); nn = nor(o); f = fbm(v * 5 + seed, 3); u = v[:, 2] / h; path = .46 * np.sign(np.sin(v[:, 2] * 2.1 + seed)) * ss(.0, .25, np.abs(np.sin(v[:, 2] * 2.1 + seed))); ln = np.exp(-((v[:, 0] - .3 * math.sin(seed) - path * (1 - .4 * u)) / .052) ** 4) * (np.abs(nn[:, 1]) > .5) * ss(.04, .1, u) * ss(.96, .86, u); lr = (np.abs((u * 5 + .5) % 1 - .5) < .03); put(o, v - nn * (.07 * ln + .012 * f)[:, None]); lit = np.maximum(ln > .4, lr * (f > .47)); setc(o, .55 + .45 * ss(.2, .8, f) * (1 - .4 * ln), ss(.55, .75, f) * .5 * (nn[:, 2] > .3), np.where(lit, .935, 0.)); L = [o]
    for k in range(6): a = k * 1.05; s = .7 + .3 * math.sin(k * 5 + seed); q = rock((s * 1.5, s * 1.1, s * .9), seed + 30 + k, 9, .78, .06, .05); at(q, (math.cos(a) * 1.35, math.sin(a) * 1.0, s * .1), (.2 * math.sin(k), .2 * math.cos(k), a)); paint(q, .15); L.append(q)
    return out(join(L), f'mono{i}', 6500)
def fang(i, h, seed, name, bend=1.5, glow=False):                        # a horn of dark stone, ribbed as if it had grown
    n = 80; pts = [(bend * u ** 2 * 1.2, .3 * math.sin(u * 3 + seed), -.6 + (h + .6) * math.sin(u * 1.45) / math.sin(1.45)) for u in [j / n for j in range(n + 1)]]
    def rad(u, a): return (.95 * (1 - u) ** .75 + .04) * (1 + .16 * np.cos(a * 3 + u * 2 + seed)) * (1 - .10 * (abs((u * 15) % 1 - .5) < .12))
    o = sweep(pts, rad, 40); v = get(o); nn = nor(o); f = np.abs(fbm(v * [1.6, 1.6, .5] + seed, 3) - .5); cr = ss(.03, .008, np.abs(fbm(v * [1.1, 1.1, .6] + seed + 20, 3) - .5)) * ss(.75, .3, v[:, 2] / h); put(o, v + nn * ((f - .1) * .22 - .08 * cr)[:, None]); paint(o, .1); ca = o.data.color_attributes['Color']; c = np.empty(len(v) * 4); ca.data.foreach_get('color', c); c = c.reshape(-1, 4); c[:, 2] = np.where((cr > .35) & glow, .935, 0); ca.data.foreach_set('color', c.ravel()); L = [o]
    for k in range(6): a = k * 1.05 + seed; s = .9 + .3 * math.sin(k * 4); q = rock((s * 1.4, s * 1.1, s), seed + 70 + k, 9, .78, .07, .06); at(q, (math.cos(a) * 1.15, math.sin(a) * 1.1, s * .1), (.2, .1, a)); paint(q, .1); L.append(q)
    return out(join(L), name, 5200)
def gear(i, R0, teeth, seed):                                            # a wheel of the great clock, half buried
    seg = teeth * 16; n = 5; V, F = [], []; a = np.arange(seg) / seg * P2; t = np.clip(np.cos(a * teeth) * 3, -1, 1) * .5 + .5; prof = [(R0 * .66, -.32), (R0 * .66, .32), (0, .32), (0, -.32)]
    for r, y in prof: rr = r if r else R0 * (.88 + .14 * t); V += [(np.cos(q) * (rr if np.isscalar(rr) else rr[k]), y, np.sin(q) * (rr if np.isscalar(rr) else rr[k])) for k, q in enumerate(a)]
    for j in range(4): F += [(j * seg + k, j * seg + (k + 1) % seg, (j + 1) % 4 * seg + (k + 1) % seg, (j + 1) % 4 * seg + k) for k in range(seg)]
    L = [mk(V, F)]; hub = sweep([(0, y, 0) for y in np.linspace(-.5, .5, 9)], lambda u, a: R0 * (.2 - .05 * (abs(u - .5) > .4)) + 0 * a, 40); L.append(hub)
    for k in range(6): q = k * P2 / 6 + .2; o = sweep([(math.cos(q) * R0 * u, 0, math.sin(q) * R0 * u) for u in np.linspace(.14, .72, 12)], lambda u, a: (.15 - .05 * math.sin(u * 3.14)) * R0 * .55 / np.maximum(.35, np.abs(np.cos(a)) ** 1 + np.abs(np.sin(a))), 16, (0, 1, 0)); L.append(o)
    o = join(L); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); weather(o, seed, .018, .065, 1, 2.); paint(o, .05); return out(o, f'gear{i}', 9000)
def dial():                                                              # a pillar of the Citadel: dark stone, brass bands, a lit slot of time
    h = 5.6; n = 70
    def rad(u, a): z = u * h; sq = 1 / np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a))); b = .78 if z < .5 else .62; b = b + (.16 if h - z < .55 else 0) + (.06 if abs(z - 1.4) < .1 or abs(z - 4.2) < .1 else 0); return b * np.minimum(sq, 1.26)
    o = sweep([(0, 0, -.3 + (h + .3) * j / n) for j in range(n + 1)], rad, 72); v = get(o); nn = nor(o); a = np.arctan2(v[:, 1], v[:, 0]); slot = (np.minimum(np.abs(v[:, 0]), np.abs(v[:, 1])) < .07) & (v[:, 2] > 1.7) & (v[:, 2] < 3.9); f = fbm(v * 3, 3); put(o, v - nn * (slot * .10 + .02 * (f - .5))[:, None]); paint(o, .05); ca = o.data.color_attributes['Color']; c = np.empty(len(v) * 4); ca.data.foreach_get('color', c); c = c.reshape(-1, 4); c[:, 2] = np.where(slot, .935, 0); ca.data.foreach_set('color', c.ravel()); return out(o, 'dial', 5200)
ALL = {'ice0': lambda: cluster(0, 5, 7, 3.4, .62, .55, 'ice0', .8), 'ice1': lambda: cluster(1, 12, 9, 2.3, .5, .8, 'ice1', .8), 'ice2': lambda: cluster(2, 23, 6, 4.8, .8, .4, 'ice2', .8), 'ridge0': lambda: ridge(0, 31, 6.4), 'ridge1': lambda: ridge(1, 57, 5.2),
       'crag0': lambda: crag(0, 7.5, 2.0, 3, .75), 'crag1': lambda: crag(1, 5.4, 2.3, 17, .75), 'rift0': lambda: cluster(0, 71, 6, 3.6, .66, .5, 'rift0', 0, True, 5), 'rift1': lambda: cluster(1, 83, 8, 2.4, .5, .85, 'rift1', 0, True, 5), 'rift2': lambda: cluster(2, 97, 5, 5.4, .9, .35, 'rift2', 0, True, 5),
       'mono0': lambda: monolith(0, 6.2, 1), 'mono1': lambda: monolith(1, 4.4, 4), 'horn0': lambda: fang(0, 8.6, 2, 'horn0', 2.2), 'horn1': lambda: fang(1, 6.0, 9, 'horn1', 1.5), 'obsid0': lambda: fang(0, 7.6, 14, 'obsid0', .8, True), 'obsid1': lambda: fang(1, 5.0, 25, 'obsid1', 1.3, True), 'scorch0': lambda: crag(0, 6.0, 2.1, 44, 0., 'scorch0'),
       'gear0': lambda: gear(0, 3.4, 16, 3), 'gear1': lambda: gear(1, 2.0, 12, 8), 'dial': dial}
exec(compile('for k, f in ALL.items():' + _b.split('\nfor k, f in ALL.items():', 1)[1], 'ruins.py', 'exec'))
