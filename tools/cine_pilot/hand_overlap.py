"""Blender BVH intersection test over the actual animated hand triangles.
Run after pose_probe.cjs <tag> <heroes> <film> <step> hands.
Use -- <tag> [strict] [near] with blender --background --python hand_overlap.py.
"""
from pathlib import Path
import numpy as np, base64, json, sys, itertools
from mathutils.bvhtree import BVHTree
args=sys.argv[sys.argv.index('--')+1:]
out=Path(__file__).resolve().parent/'out'
def tree(verts,faces):
    return BVHTree.FromPolygons(verts.tolist(),faces,all_triangles=True)
def collides(a,b):
    return np.all(a.max(axis=0)>b.min(axis=0)) and np.all(b.max(axis=0)>a.min(axis=0))
def run(p):
    r=json.loads(p.read_bytes())
    n=r['frames'];dt=r['spacing']/30
    def load(which):
        x=r[which]
        return np.frombuffer(base64.b64decode(x['coord']),'<f4').reshape(n,-1,3),x['tri']
    a,ta=load('a')
    b,tb=load('b')
    touched=[]
    checked=0
    for i,(av,bv) in enumerate(zip(a,b)):
        if r['id']=='the_signal' and (i+1)*dt>=27.29:continue  # Lyra hidden on the beach
        checked+=1
        if collides(av,bv) and tree(av,ta).overlap(tree(bv,tb)):touched.append(i)
    def time(i):return round((i+1)*dt,3)
    groups=[(time(k[0]),time(k[-1])) for k in (list(g) for _,g in itertools.groupby(touched,key=lambda j,c=itertools.count():j-next(c)))]
    print(p.stem,checked,'of',n,'frames',len(ta),len(tb),'triangles.',len(touched),'intersecting',groups[:12])
    if 'near' in args:
        times={'the_signal':[17,18,19,20,21,25,27],'last_time':[18.9,19.5,20,21.5,25,41,51,63,66],'the_oath':[14,17,18,19,20,21,28,38,40],'anchor':[22,23,24,24.5,28.5],'revive':[19.75,20,20.5,21.5,23,24.5,25]}[r['id']]
        def distance(t):
            i=round(t/dt)-1
            if i in touched:return 'hit'
            tbvh=tree(b[i],tb)
            return round(1000*min(tbvh.find_nearest(v)[3] for v in a[i]),2)
        print('Sampled distance in mm', {t:distance(t) for t in times if 1 <= round(t/dt) <= n})
    report.append(dict(scene=r['id'],sample=p.stem,frames=n,checked=checked,spacing=r['spacing'],intersections=len(touched),times=groups))
    return len(touched)
films={'last_time','the_signal','the_oath','anchor','revive'}
heroes={'vanguard','ranger','arcanist','berserker'}
report=[]
files=[out/f'{tag}-{film}-{cls}.json' for tag in args[0].split(',')
       for film in sorted(films) for cls in sorted(heroes)]
files=[p for p in files if p.is_file()]
assert files
hits=sum(run(p) for p in files)
(out/(args[0].split(',')[0]+'-contact-report.json')).write_text(json.dumps(report,indent=2))
print('Total tested frames',sum(x['checked'] for x in report),'collisions',hits)
if 'strict' in args: assert not hits, f'{hits} frames with hand intersections'
