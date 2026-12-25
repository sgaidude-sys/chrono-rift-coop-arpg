import bpy,bmesh,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R='C:/Users/Desmond/AppData/Local/Temp/claude/s/921802740378/scratchpad/wt/faces/public/assets/models/npcs/'
D='C:/Users/Desmond/AppData/Local/Temp/claude/s/921802740378/scratchpad/ag2/faces/'
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=R+'npc_ranger_faces.glb')
o=bpy.data.objects['Superhero_Female'];ey=bpy.data.objects['Eyes'];br=bpy.data.objects['Eyebrows']
bm=bmesh.new();bm.from_mesh(o.data);bm.transform(o.matrix_world);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0002)
# boundary loops
seen=set();loops=[]
for e in bm.edges:
    if e.is_boundary and e not in seen:
        L=[];st=[e]
        while st:
            f=st.pop()
            if f in seen:continue
            seen.add(f);L.append(f)
            for v in f.verts:st+=[g for g in v.link_edges if g.is_boundary and g not in seen]
        P=np.array([v.co for f in L for v in f.verts]);loops.append((len(L),P.min(0).round(4).tolist(),P.max(0).round(4).tolist()))
for l in loops:print('LOOP',l)
E2=np.array([ey.matrix_world@v.co for v in ey.data.vertices]);r=E2[:,0]>0;print('EYE',E2[r].min(0),E2[r].max(0));B=np.array([br.matrix_world@v.co for v in br.data.vertices]);r=B[:,0]>0;print('BROW',B[r].min(0),B[r].max(0))
bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary and e.verts[0].co.z>1.5 and abs(e.verts[0].co.x)<.03 and e.verts[0].co.z<1.61],sides=0)
bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
me=bpy.data.meshes.new('h');bm.to_mesh(me);h=bpy.data.objects.new('h',me);bpy.context.scene.collection.objects.link(h);s=h.modifiers.new('s','SUBSURF');s.levels=2
ev=h.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();ev.calc_loop_triangles()
V=np.array([v.co for v in ev.vertices]);T=np.array([t.vertices for t in ev.loop_triangles]);print('V',len(V))
EY=E2;ey.data.calc_loop_triangles();ET=np.array([t.vertices for t in ey.data.loop_triangles])
np.savez(D+'lyra_head.npz',V=V,T=T,EV=EY,ET=ET)
b=BVHTree.FromPolygons([Vector(v) for v in V],T.tolist())
def pr(z,y0=.02):
    r=[]
    for th in range(0,100,10):
        a=np.radians(th);h=b.ray_cast(Vector((0,y0,z)),Vector((np.sin(a),-np.cos(a),0)));r.append(None if h[0] is None else (round(h[0].x*1000,1),round(h[0].y*1000,1)))
    return r
for z in np.arange(1.72,1.47,-.01):print('%.3f'%z,pr(z))
