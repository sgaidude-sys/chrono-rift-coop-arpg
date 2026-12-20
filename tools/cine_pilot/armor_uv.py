"""Repair packed hero UVs without changing the skin, vertex order or gameplay mesh.
Run in Blender first, then with Python (numpy + opencv-python) for WebP packing.
Original local assets are retained in out/armor-original for repeatable bakes.
"""
import json, struct, hashlib
from pathlib import Path
import numpy as np
try:
    import bpy
except ImportError:
    bpy = None
    import cv2

OUT = Path(__file__).resolve().parent / 'out'
HEROES = OUT.parents[2] / 'public/assets/models/heroes'
# Largest empty squares inside each 1024 atlas. Checked again at pack time.
PADS = dict(vanguard=(416,108,39,4), ranger=(574,291,23,1),
            arcanist=(664,785,30,2), berserker=(251,338,39,4))

def decode(src):
    n, = struct.unpack_from('<I',src,12)
    g = json.loads(src[20:20+n])
    assert len(src)==n+28+g['buffers'][0]['byteLength']
    chunks = [bytearray(src[28+n+v.get('byteOffset',0):28+n+v.get('byteOffset',0)+v['byteLength']]) for v in g['bufferViews']]
    def a(idx,typ,width):
        item=g['accessors'][idx]
        assert item['bufferView']==idx and not item.get('byteOffset')
        return np.frombuffer(chunks[idx],typ,count=item['count']*width).reshape(-1,width)
    return g,chunks,a(0,'<u2',1).reshape(-1,3),a(1,'<f4',3),a(2,'i1',4),a(3,'<u2',2)

def encode(g,chunks):
    data=bytearray()
    for v,chunk in zip(g['bufferViews'],chunks):
        v.update(byteOffset=len(data),byteLength=len(chunk))
        data.extend(chunk)
        data.extend(b'\0'*(-len(data)%4))
    g['buffers'][0]['byteLength']=len(data)
    s=json.dumps(g,separators=(',',':')).encode()
    s+=b' '*(-len(s)%4)
    return struct.pack('<4sIII4s',b'glTF',2,len(s)+len(data)+28,len(s),b'JSON')+s+struct.pack('<I4s',len(data),b'BIN\0')+data

def area(uv,tri):
    a,b,c=uv[tri].astype('i8').transpose(1,0,2)
    return (b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(b[:,1]-a[:,1])*(c[:,0]-a[:,0])

def heal_slivers(uv,tri):
    # Search within 1/8 of one atlas pixel. Preserve all adjacent UV orientations.
    for f in np.flatnonzero(area(uv,tri)==0):
        if area(uv,tri[[f]])[0]:continue
        best=None
        for i in tri[f]:
            adj=tri[np.any(tri==i,axis=1)]
            old=area(uv,adj)
            start=uv[i].astype('i8')
            for du,dv in [(8,0),(-8,0),(0,8),(0,-8),(5,5),(-5,5),(5,-5),(-5,-5)]:
                uv[i]=start+[du,dv]
                new=area(uv,adj)
                if np.all(new!=0) and np.all(old*new>=0):
                    score=np.min(abs(new))
                    if best is None or score>best[0]:best=score,i,uv[i].copy()
            uv[i]=start
        assert best
        uv[best[1]]=best[2]

def unwrap(cls,slot,src,cache):
    cx,cy,room,count=PADS[cls]
    g,chunks,tri,pos,norm,uv=decode(src)
    caps=np.all(uv[tri]==uv[tri[:,0:1]],axis=(1,2))
    ids=np.unique(tri[caps])
    assert len(ids)==98*count and caps.sum()==180*count
    assert not np.intersect1d(ids,tri[~caps]).size
    mesh=bpy.data.meshes.new(cls+' • armor')
    mesh.from_pydata(pos[:,[0,2,1]]*[1,-1,1],[],tri.tolist(),shade_flat=False)
    mesh.update()
    obj=bpy.data.objects.new(cls,mesh)
    bpy.context.collection.objects.link(obj)
    obj.location.x=slot*1.65
    obj.vertex_groups.new(name='Pauldrons').add(ids.tolist(),1.,'REPLACE')
    # Seven concentric loops per plate, including the rolled edge and underside.
    # Independent caps share a common brushed finish. Vertex dye remains unique.
    angles=np.arange(14)*2*np.pi/14
    uv_ring=np.column_stack((np.cos(angles),np.sin(angles)))
    radii=np.array([.145,.40,.61,.745,.84,.925,1.])*(room-10)
    smooth=np.array([v.normal[:] for v in mesh.vertices])[:,[0,2,1]]*[1,1,-1]
    for plate in ids.reshape(-1,7,14):
        assert np.all(np.diff(plate.flatten())==1)
        uv[plate]=np.rint(([cx,cy]+radii[:,None,None]*uv_ring[None,:,:])*65535/1024)
        # A triangulated flat crown can have nearly collinear fan triangles.
        # Use the next ring for a consistent outward slope around its perimeter.
        n=smooth[plate]
        n[0]=n[1]*.34+[0,.66,0]
        n=n*.78+.11*(np.roll(n,1,axis=1)+np.roll(n,-1,axis=1))
        n/=np.linalg.norm(n,axis=-1,keepdims=True)
        norm[plate,:3]=np.rint(n*127)
    heal_slivers(uv,tri)
    layer=mesh.uv_layers.new(name='UVMap')
    loop_uv=uv[tri.ravel()].astype('f4')/65535
    loop_uv[:,1]=1-loop_uv[:,1]
    layer.data.foreach_set('uv',loop_uv.flatten())
    layer.data.foreach_get('uv',loop_uv.ravel())
    loop_uv[:,1]=1-loop_uv[:,1]
    uv[tri.ravel()]=np.rint(loop_uv*65535)
    mesh.normals_split_custom_set_from_vertices((norm[:,[0,2,1]]*[1,-1,1]/127).tolist())
    mesh.update()
    assert np.all(area(uv,tri)!=0)
    # Subtle concentric brushing. No new texture samples, meshes or materials.
    pad=room-4
    y,x=(np.mgrid[-pad:pad,-pad:pad]+.5)/(room-10)
    r=np.hypot(x,y)
    wave=np.sin(41*r+1.3*y)
    edge=np.clip((r-.65)/.19,0,1)
    flat=0*r
    maps=[(128+wave*2*x,128-wave*2*y,flat+255),
          (250+wave*1.8,250+wave*1.8,249+wave*1.8),
          (flat+255,169+wave*6-27*edge,150+46*edge+wave*3)]
    np.savez(cache,uv=uv,norm=norm,maps=np.clip(maps,0,255).astype('u1').transpose(0,2,3,1),source=hashlib.sha256(src).hexdigest())
    print(cls,int(caps.sum()),'shoulder faces unwrapped, 0 collapsed UVs')

def pack(cls,src,cache):
    cx,cy,room,count=PADS[cls]
    g,chunks,tri,pos,norm,uv=decode(src)
    baked=np.load(cache)
    assert str(baked['source'])==hashlib.sha256(src).hexdigest()
    old=area(uv,tri)
    mask=np.ones((1024,1024),dtype='u1')
    for polygon in np.rint(uv[tri[old!=0]]*(1024/65535)).astype('i4'):
        cv2.fillConvexPoly(mask,polygon,0)
    assert cv2.distanceTransform(mask,cv2.DIST_C,3)[cy,cx]>=room
    norm[:]=baked['norm']
    uv[:]=baked['uv']
    assert np.all(area(uv,tri)!=0)
    assert [i['bufferView'] for i in g['images']]==[7,8,9]
    for idx,tile in enumerate(baked['maps'],7):
        rgb=cv2.imdecode(np.frombuffer(chunks[idx],'u1'),cv2.IMREAD_UNCHANGED)
        assert rgb.shape==(1024,1024,3)
        r=len(tile)//2
        rgb[cy-r:cy+r,cx-r:cx+r]=tile[:,:,::-1]
        ok,img=cv2.imencode('.webp',rgb,[cv2.IMWRITE_WEBP_QUALITY,91])
        assert ok
        chunks[idx]=img.tobytes()
    output=encode(g,chunks)
    after=decode(output)
    before=decode(src)
    for i in (0,1,4,5,6,10):assert before[1][i]==after[1][i]
    assert not (area(after[5],after[2])==0).any()
    print(cls,int((old==0).sum()),'fixed, change',len(output)-len(src),'bytes')
    return output

if __name__=='__main__':
    if bpy:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    staged={}
    for slot,cls in enumerate(PADS):
        p=HEROES/f'hero_{cls}.glb'
        original=OUT/'armor-original'/p.name
        original.parent.mkdir(exist_ok=True,parents=True)
        if not original.exists():
            source=p.read_bytes()
            _,_,faces,_,_,coords=decode(source)
            if not np.any(area(coords,faces)==0):
                print(cls,'atlas already clean')
                continue
            original.write_bytes(source)
        src=original.read_bytes()
        cache=OUT/(cls+'-bake.npz')
        if bpy: unwrap(cls,slot,src,cache)
        else:
            staged[p]=pack(cls,src,cache)
            assert p.read_bytes() in (src,staged[p]),'Unexpected changes to '+str(p)
    if bpy and bpy.context.scene.objects:
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'Chrono-Rift-Armor-UV.blend'),compress=True)
    for p,data in staged.items():p.write_bytes(data)
