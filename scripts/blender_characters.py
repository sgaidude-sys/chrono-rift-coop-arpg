"""Blender 5.x background character pass. From the project root, run
blender -b --factory-startup --python-exit-code 1 -P scripts/blender_characters.py -- SOURCE DEST
SOURCE is the unmodified public/assets/models tree from ee16a47. Use a separate
DEST for review. The animated nodes, joint matrices and clip bytes bypass FBX
and Blender's animation resampling. All sculpting is in glTF bind coordinates.
"""
import json
import math
import struct
import sys
from pathlib import Path
from math import pi, sin, cos
import bpy
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

POS, NOR, UV, COL, J, W = 'POSITION NORMAL TEXCOORD_0 COLOR_0 JOINTS_0 WEIGHTS_0'.split()


def ramp(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


class Asset:
    def __init__(self, path):
        raw = path.read_bytes()
        n = struct.unpack_from('<I', raw, 12)[0]
        self.doc = doc = json.loads(raw[20:20+n])
        assert not doc['asset'].get('extras', {}).get('characterPass'), 'Use the original GLB'
        self.src = raw[28+n:]
        self.source_images = doc.get('images',[])
        self.old_a, self.old_v = doc['accessors'], doc['bufferViews']
        self.a, self.v, self.data = [], [], bytearray()
        self.groups = []
        for mesh in doc['meshes']:
            parts = []
            for p in mesh['primitives']:
                attrs = p['attributes']
                # No lightmaps or secondary UV sets are sampled on the rigs.
                parts.append(({k:self.read(i) for k,i in attrs.items()
                               if k in (POS,NOR,UV,COL,J,W,'TANGENT')}, self.read(p['indices']).ravel()))
            self.groups.append(parts)
        self.names = [doc['nodes'][i]['name'] for i in doc['skins'][0]['joints']]

    def read(self, idx):
        acc = self.old_a[idx]
        v = self.old_v[acc['bufferView']]
        dt = np.dtype({5126:'f',5120:'i1',5121:'u1',5123:'u2',5125:'u4'}[acc['componentType']])
        n = int(acc['type'][-1]) if acc['type'] != 'SCALAR' else 1
        x = np.ndarray((acc['count'], n), dt, buffer=self.src,
                       offset=v.get('byteOffset',0)+acc.get('byteOffset',0),
                       strides=(v.get('byteStride',dt.itemsize*n),dt.itemsize))
        if acc.get('normalized'):
            return np.maximum(-1,x.astype('f') / float(np.iinfo(dt).max))
        return x.copy()

    def view(self, data, **kwargs):
        self.data.extend(bytes(-len(self.data)%4))
        self.v.append(dict(buffer=0, byteOffset=len(self.data), byteLength=len(data), **kwargs))
        self.data.extend(data)
        return len(self.v)-1

    def encode(self, k, x):
        meta = {}
        if k == POS:
            assert np.all(np.isfinite(x))
            x = x.astype('<f4')
            meta.update(min=x.min(0).tolist(), max=x.max(0).tolist())
        elif k == W:
            x = x / x.sum(axis=1)[:,None] * 255
            x = np.rint(x).astype('i4')
            x[np.arange(len(x)),x.argmax(1)] += 255-x.sum(1)
            assert np.all((x>=0)&(x<=255))
            x = x.astype('u1')
        elif k in (NOR,'TANGENT'):
            x = np.rint(x.clip(-1,1)*127).astype('i1')
        elif k == COL:
            x = np.rint(x.clip(0,1)*255).astype('u1')
        elif k == UV and x.min() >= 0 and x.max() <= 1:
            x = np.rint(x*65535).astype('<u2')
        elif k == 'indices':
            assert x.max()<65536
            x = x.astype('<u2').reshape(-1,1)
        elif k == J:
            assert x.max() < len(self.names)
            x = x.astype('u1')
        if k not in ('indices',J) and x.dtype.kind != 'f':
            meta.update(normalized=True)
        width = x.shape[1]
        opts = dict(target=34963 if k=='indices' else 34962)
        if width==3 and x.itemsize==1:
            x = np.pad(x,((0,0),(0,1)))
            opts.update(byteStride=4)
        typ = {'b':5120,'B':5121,'H':5123,'f':5126}[x.dtype.char]
        self.a.append(dict(bufferView=self.view(x.tobytes(),**opts),componentType=typ,
                           count=len(x),type='SCALAR' if width==1 else 'VEC'+str(width),**meta))
        return len(self.a)-1

    def save(self, path, batches):
        doc = self.doc
        assert len(batches)==len(doc['meshes'])
        for mesh, groups in zip(doc['meshes'],batches):
            mesh['primitives'] = []
            for material,parts in groups:
                attr, ind = join(parts)
                assert ind.max()<len(attr[POS]) and len(ind)%3==0
                mesh['primitives'].append(dict(material=material, indices=self.encode('indices',ind),
                    attributes={k:self.encode(k,x) for k,x in attr.items()}))
        # Compact views once, retaining the original clip samples, images and inverse bind data.
        va, vv = {}, {}
        def keep(obj,key,accessor=True):
            old = obj[key]
            lookup = va if accessor else vv
            if old not in lookup:
                if accessor:
                    acc = self.old_a[old].copy()
                    keep(acc,'bufferView',False)
                    lookup[old] = len(self.a)
                    self.a.append(acc)
                else:
                    v = self.old_v[old]
                    off = v.get('byteOffset',0)
                    lookup[old] = self.view(self.src[off:off+v['byteLength']],
                        **{k:v[k] for k in ('byteStride','target') if k in v})
            obj[key] = lookup[old]
        for img in self.source_images: keep(img,'bufferView',False)
        for skin in doc['skins']: keep(skin,'inverseBindMatrices')
        for clip in doc.get('animations',[]):
            for s in clip['samplers']:
                keep(s,'input')
                keep(s,'output')
        for k in ('extensionsUsed','extensionsRequired'):
            if 'KHR_mesh_quantization' not in doc.setdefault(k,[]):
                doc[k].append('KHR_mesh_quantization')
        doc['asset'].setdefault('extras',{})['characterPass']=2
        doc.update(bufferViews=self.v,accessors=self.a,buffers=[dict(byteLength=len(self.data))])
        data = self.data
        data.extend(bytes(-len(data)%4))
        desc = json.dumps(doc,separators=(',',':'),allow_nan=False).encode()
        desc += b' '*(-len(desc)%4)
        path.parent.mkdir(exist_ok=True,parents=True)
        path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(desc)+len(data),len(desc),b'JSON')
                         +desc+struct.pack('<I4s',len(data),b'BIN\0')+data)
        print(path.name,path.stat().st_size,flush=True)


def join(parts):
    base, ids = 0, []
    for attr, faces in parts:
        assert attr.keys()==parts[0][0].keys()
        ids.append(faces.astype('i4')+base)
        base += len(attr[POS])
    return {k:np.concatenate([a[k] for a,_ in parts]) for k in parts[0][0]}, np.concatenate(ids)


def surface(part, radius, strength, grain=0):
    """Blender rest-pose BVH, fixed cosine-weighted hemisphere and seamless 3D noise."""
    a, indices = part
    coords = a[POS]
    tris = indices.reshape(-1,3)
    mesh = bpy.data.meshes.new('Surface bake')
    mesh.from_pydata(coords.tolist(),[],tris.tolist())
    mesh.update()
    tree = BVHTree.FromPolygons(coords.tolist(),tris.tolist(),all_triangles=True)
    if NOR not in a:
        a[NOR] = np.array([tuple(v.normal) for v in mesh.vertices],dtype='f')
    rays = []
    for i in range(12):
        r = math.sqrt((i+.5)/12)
        rays.append(Vector((cos(i*2.39996)*r,sin(i*2.39996)*r,math.sqrt(1-r*r))))
    values = []
    for v, normal in zip(mesh.vertices,a[NOR]):
        n = Vector(normal).normalized()
        rot = n.to_track_quat('Z','Y')
        origin = v.co+n*radius*.012
        occlusion = 0
        for ray in rays:
            d = tree.ray_cast(origin,rot@ray,radius)[3]
            if d is not None: occlusion += 1-d/radius
        values.append(max(.32,1-strength*occlusion/12)*(1+grain*noise.noise(v.co*19,noise_basis='PERLIN_ORIGINAL')))
    bpy.data.meshes.remove(mesh)
    return np.array(values)[:,None]



def fittings(asset, name):
    # Raised, fluted shoulder lames. Vertex colours sample a light area of each
    # original atlas, keeping skin, cloth and metal in the same draw call.
    ytop, width, dye, patch = {
        'arcanist':(1.413,.098,[.11,.066,.20],(335,11)),
        'berserker':(1.365,.123,[.135,.062,.043],(640,16)),
        'ranger':(1.375,.084,[.051,.122,.075],(435,130)),
        'vanguard':(1.45,.119,[.15,.17,.235],(899,740))
    }[name]
    metal=np.array([.57,.38,.159] if name!='arcanist' else [.54,.55,.69])
    points,shades,faces=[],[],[]
    for sign in (-1,1):
        if name=='ranger' and sign<0: continue
        span=width*.85*(.76 if name=='berserker' and sign>0 else 1)
        for layer in range(2 if name in ('vanguard','berserker') else 1):
            off=len(points)
            # Domed plate with turned lip, narrow bright trim and dark lower edge.
            for i,(t,r) in enumerate(((0,.16),(.26,.65),(.63,.95),(.8,1),(.84,1.04),(.92,1.05),(1.,.98))):
                for j in range(14):
                    theta=2*pi*j/14
                    ridge=1+.065*cos(7*theta)
                    x=sign*(.162+layer*.029+.016*t+span*r*cos(theta)*ridge)
                    y=ytop+.033-layer*.038-span*(t*.72+.28*t*cos(theta))
                    z=-.084+span*r*sin(theta)*ridge
                    points.append((x,y,z))
                    shade=metal if i in (0,4,5) else np.array(dye)
                    shades.append(shade*(.83+.14*cos(7*theta))*(.42 if i==6 else 1.))
                    if i:
                        h=off+(i-1)*14+j
                        k=off+(i-1)*14+(j+1)%14
                        tri=[h,k,k+14,h,k+14,h+14]
                        faces.extend(tri if sign==1 else tri[::-1])
            for j in range(1,13):
                tri=[off,off+j+1,off+j]
                faces.extend(tri if sign==1 else tri[::-1])
    mesh=bpy.data.meshes.new('Gorget plates')
    mesh.from_pydata(points,[],np.array(faces).reshape(-1,3).tolist())
    mesh.update()
    normals=np.array([tuple(v.normal) for v in mesh.vertices],'f')
    bpy.data.meshes.remove(mesh)
    # A single blend per rigid plate keeps the edging straight during slashes.
    sides=['l' if p[0]>0 else 'r' for p in points]
    joints=np.array([(asset.names.index('clavicle_'+s),asset.names.index('upperarm_'+s),0,0)
                     for s in sides])
    trim={POS:np.array(points,'f'),NOR:normals,COL:np.array(shades),
          J:joints,W:np.tile([.64,.36,0.,0.],(len(points),1)),
          UV:np.tile((np.array(patch)+.5)/1024,(len(points),1))}
    return trim,np.array(faces)

def hero(asset, name):
    part = asset.groups[0][0]
    a = part[0]
    x,y,z = a[POS].T
    top = y.max()
    # Taper from the neckline to avoid a seam at the head joint, keep hand and socket positions.
    head = ramp(top-.355,top-.18,y)
    x *= 1-.125*head
    z -= (z+.071)*.11*head
    y -= .105*head*(y-top+.26)
    # Reinforce the fitted bodice, shin guards and boot silhouette without scaling the bones.
    waist = ramp(.48,.61,y/top)*ramp(.79,.68,y/top)*ramp(.26,.13,abs(x))
    x *= 1+.065*waist
    z += .009*waist*ramp(-.1,.025,z)
    greave = ramp(.02,.1,y/top)*ramp(.35,.22,y/top)*ramp(-.23,-.14,z)
    z += (z+.052)*.115*greave
    x += (x-np.sign(x)*.085)*.095*greave
    light = surface(part,.085,.81,.038)
    # Cooler shadows, dark leather at the hem, warm articulated upper armour.
    dirt = ramp(.34,.015,y)
    color = light * (1-dirt[:,None]*np.array([.24,.31,.39]))
    tint={'vanguard':[.92,.90,.86],'berserker':[.95,.86,.83],
          'arcanist':[.87,.87,.95],'ranger':[.86,.92,.83]}[name]
    a[COL] = color*np.array(tint)
    m = asset.doc['materials'][0]
    m['name']='Ashenvale_'+name
    m['normalTexture']['scale']=.86
    m['pbrMetallicRoughness'].update(metallicFactor=.69,roughnessFactor=.97)
    return [[(0,[part,fittings(asset,name)])]]


def combine(asset, anchor, groups):
    # All pieces here are bound to a single armature in the same coordinate system.
    # Keep every node index stable, since animation channels index the node array.
    for node in asset.doc['nodes']:
        if 'mesh' not in node: continue
        assert node.get('skin')==0 and not any(k in node for k in ('matrix','translation','rotation','scale'))
        if node['mesh'] == anchor: node['mesh'] = 0
        else:
            del node['mesh'],node['skin']
    asset.doc['meshes']=[asset.doc['meshes'][anchor]]
    return [groups]


def imp(asset, frost):
    groups = []
    base = 3 if frost else 0
    if frost:
        groups.append((0,[g[0] for g in asset.groups[:base]]))
    skin = []
    for mesh, group in zip(asset.doc['meshes'][base:],asset.groups[base:]):
        a, ids = group[0]
        x,y,z = a[POS].T
        label = mesh['name']
        pigment = np.ones((len(x),3))
        if label=='Imp_Body':
            # Longer swept ears, lowered brow, weathered extremities and swept-back horn tips.
            ear = ramp(.105,.19,abs(x))*ramp(1.38,1.43,y)*ramp(1.51,1.47,y)
            z -= ear*.073
            y += ear*.044
            x *= 1-.082*ramp(1.35,1.46,y)
            horn = ramp(1.52,1.65,y)
            z -= .087*horn
            y += .036*horn
            shoulder = ramp(.115,.17,abs(x))*ramp(.34,.2,abs(x))*ramp(1.14,1.26,y)*ramp(1.39,1.31,y)
            y += (y-1.24)*shoulder*.19
            z += z*shoulder*.25
            pigment *= [.17,.56,.92] if frost else [.79,.57,.49]
            pigment *= (1-.52*horn[:,None])*(.58+.42*ramp(.06,.62,y)[:,None])
            pigment *= surface((a,ids),.073,.67,.20)
        elif label=='Imp_Shorts':
            pigment *= [.31,.29,.26]
        else:
            pigment *= [.57,.56,.54] if frost else [.65,.56,.46]
        a[COL] = pigment * (a[COL][:,:3] if COL in a else 1.)
        skin.append((a,ids))
    m=asset.doc['materials'][int(frost)]
    m['normalTexture']['scale']=1.13
    m['pbrMetallicRoughness'].update(metallicFactor=.62,roughnessFactor=.95)
    m['emissiveFactor']=[.24,.79,1.] if frost else [1.,.29,.046]
    groups.append((int(frost),skin))
    # These duplicated slots use the exact same source images and sampler.
    asset.doc['materials'].pop()
    asset.doc['textures']=asset.doc['textures'][:4]
    return combine(asset,base,groups)


class Sculpt:
    """Tapered, joint-bound geometry. Generate the smooth normals in Blender."""
    def __init__(self):
        self.points, self.faces, self.joints, self.shades = [], [], [], []

    def sweep(self, joint, rings, color, sides=7, aspect=1., tip=None):
        centers = [Vector(r[:3]) for r in rings]
        first = len(self.points)
        for i,(p,ring) in enumerate(zip(centers,rings)):
            axis = (centers[min(i+1,len(rings)-1)]-centers[max(0,i-1)]).normalized()
            if i==0: u = axis.orthogonal().normalized()
            v = axis.cross(u).normalized()
            u = v.cross(axis).normalized()
            radius = ring[3]
            for j in range(sides):
                ang = 2*pi*j/sides
                q = p + (u*cos(ang)+v*(sin(ang)*aspect))*radius
                self.points.append(tuple(q))
                self.joints.append((joint,0,0,0))
                t = i/(len(rings)-1)
                shade = np.array(color)*(1-t)+np.array(tip if tip is not None else color)*t
                self.shades.append(shade*(.90+.1*cos(ang*3)))
                if i:
                    a=first+(i-1)*sides+j
                    b=first+(i-1)*sides+(j+1)%sides
                    self.faces.extend((a,b,b+sides,a,b+sides,a+sides))

    def finish(self):
        n=len(self.points)
        a={POS:np.array(self.points,'f'),J:np.array(self.joints,'u1'),W:np.tile([1.,0,0,0],(n,1)),
           COL:np.array(self.shades)}
        ids=np.array(self.faces)
        mesh=bpy.data.meshes.new('Hand shaped details')
        mesh.from_pydata(self.points,[],ids.reshape(-1,3).tolist())
        mesh.update()
        a[NOR]=np.array([tuple(v.normal) for v in mesh.vertices],dtype='f')
        bpy.data.meshes.remove(mesh)
        return a,ids


def painted(name, roughness, metal=0):
    return dict(name=name,doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=metal,roughnessFactor=roughness))




def curve_hide(part):
    # Single level of edge refinement for the 804-triangle original hide only.
    # Share edge vertices. Identical bind points on split seams must stay welded
    # even where the artist has left a hard normal or changed the UV island.
    a,idx=part
    f=idx.reshape(-1,3).astype('i4')
    _,group=np.unique(a[POS],axis=0,return_inverse=True)
    normals=np.zeros((group.max()+1,3))
    np.add.at(normals,group,a[NOR])
    normals=normals[group]
    normals/=np.maximum(1.e-7,np.linalg.norm(normals,axis=1,keepdims=True))
    a[NOR]=a[NOR]*.42+normals*.58
    a[NOR]/=np.maximum(1.e-7,np.linalg.norm(a[NOR],axis=1,keepdims=True))
    edges,inv=np.unique(np.sort(np.stack((f,np.roll(f,-1,axis=1)),axis=-1).reshape(-1,2),axis=1),
                        axis=0,return_inverse=True)
    u,v=edges.T
    p,q,r=f.T
    pq,qr,rp=inv.reshape(-1,3).T+len(a[POS])
    tris=np.stack((p,pq,rp,pq,q,qr,rp,qr,r,pq,qr,rp),axis=1)
    mids={k:(x[u]+x[v])*.5 for k,x in a.items() if k not in (J,W)}
    span=a[POS][v]-a[POS][u]
    # Straight seam borders must also match the unrefined membrane during wing beats.
    tension=1-ramp(1.85,2.08,mids[POS][:,1])*ramp(.33,.08,mids[POS][:,2])
    mids[POS] += tension[:,None]*(np.sum(span*normals[v],1)[:,None]*normals[v]
                  -np.sum(span*normals[u],1)[:,None]*normals[u])*.095
    mids[NOR] /= np.maximum(1e-7,np.linalg.norm(mids[NOR],axis=1,keepdims=True))
    joints=np.zeros((len(edges),4),'i4')
    weights=np.zeros((len(edges),4),'f')
    for i,edge in enumerate(edges):
        influences={}
        for j,w in zip(a[J][edge].flat,a[W][edge].flat):
            if w: influences[j]=influences.get(j,0)+w
        for k,(bone,w) in enumerate(sorted(influences.items(),key=lambda x:(-x[1],x[0]))[:4]):
            joints[i,k]=bone
            weights[i,k]=w
    mids[J],mids[W]=joints,weights
    return {k:np.concatenate([x,mids[k]]) for k,x in a.items()},tris.ravel()


def hide_texture(asset, parts):
    """A repeatable 128px relief tile. Build it offline, no game shader patch."""
    import zlib
    size=128
    yy,xx=np.mgrid[:size,:size]/float(size)
    # Stagger each row and overlap the rim of one scale with the next.
    u=xx*8+.073*np.sin(yy*6*pi)+.029*np.cos(xx*8*pi)
    v=yy*8+.049*np.sin(xx*10*pi)
    row=np.floor(v)
    def plate(shift):
        x=(u+.5*(row+shift))%1-.5
        y=v-row-shift
        t=np.sqrt((x*1.99)**2+(y*.99)**2)
        return (1-ramp(.81,1.,t))*(.55+.45*(1-t))*(.28+.72*ramp(-.32,.47,y))
    height=np.maximum(plate(0),plate(1))
    height+=np.sin((u+v)*3.14159)*.032+np.sin((u-v)*2*pi)*.013
    def slope(axis):
        return (np.roll(height,1,axis)-np.roll(height,-1,axis))*.84
    norm=np.stack([slope(1),slope(0),np.ones_like(height)],axis=2)
    norm/=np.linalg.norm(norm,axis=2,keepdims=True)
    # Generate a PNG directly to keep raw linear normals out of view transforms.
    def chunk(tag,b):
        return struct.pack('>I',len(b))+tag+b+struct.pack('>I',zlib.crc32(tag+b))
    image=np.rint(127.5+norm*127.5).astype('u1')
    raw=b''.join(b'\0'+line.tobytes() for line in image)
    png=(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',size,size,8,2,0,0,0))+
         chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b''))
    asset.doc['images']=[dict(bufferView=asset.view(png),mimeType='image/png')]
    asset.doc['textures']=[dict(source=0)]
    asset.doc['materials'][0]['normalTexture']=dict(index=0,scale=.79)
    for i,(a,_) in enumerate(parts):
        x,y,z=a[POS].T
        if i==0:
            a[UV]=np.stack((x+.78*z,y+.19*z),axis=1)*1.13
        else:
            a[UV]=np.zeros((len(x),2),'f')

def dragon(asset):
    body,eyes=asset.groups
    # Widen the wing seam before refinement so the membrane and its leading edge coincide.
    for a,_ in body[:2]:
        x,y,z=a[POS].T
        wing=ramp(2.08,2.46,y)*ramp(.1,-.28,z)*ramp(.35,.58,abs(x))
        x += np.sign(x)*wing*(abs(x)-.35)*.24
        z -= .08*wing
    body[0]=curve_hide(body[0])
    scale, garnet, ivory = [.062,.042,.041],[.23,.052,.018],[.69,.48,.25]
    for i,((a,idx),base) in enumerate(zip(body,([.145,.042,.026],[.163,.026,.009],
                                                [.22,.083,.024],[.37,.24,.134]))):
        del a[UV]
        x,y,z=a[POS].T
        # Draw out the muzzle and thicken the lower jaw at the hinge.
        snout=ramp(1.23,1.67,z)
        z += snout*.145
        y -= snout*.065
        color = a[COL][:,:3]*base*surface((a,idx),.22,.44,.18)
        if i==0:
            flakes=np.array([noise.noise(Vector((u*9,v*13,w*8)),noise_basis='PERLIN_ORIGINAL')
                             for u,v,w in a[POS]])
            color *= ((1-.55*ramp(3.28,3.58,y))*(1+.55*flakes))[:,None]
        if i==1:
            color *= (.62+.48*ramp(2.25,3.5,y))[:,None]
        a[COL]=color
    for i,(a,idx) in enumerate(eyes):
        x,y,z = a[POS].T
        if i:
            # Reduce the orange orb to an inset eye under the existing eyelid.
            x[:] = np.sign(x)*.362+(x-np.sign(x)*.35)*.86
            y[:] = (y+.035)*.58-.031
            z[:] = (z-.03)*.72+.036

    hide=Sculpt()
    crest=Sculpt()
    for sign in (-1,1):
        def mirror(tool,bone,rings,*args,**kwargs):
            tool.sweep(bone,[(sign*x,y,z,r) for x,y,z,r in rings],*args,**kwargs)
        # Brow ridges, swept ivory horns and cheek spurs.
        mirror(hide,5,[(.16,3.27,1.38,.008),(.35,3.34,1.2,.104),
                       (.432,3.30,.92,.096),(.52,3.40,.59,.003)],garnet,8,tip=scale)
        mirror(hide,5,[(.341,3.30,1.01,.126),(.434,3.52,.91,.099),
                       (.49,3.67,.74,.058),(.507,3.79,.49,.003)],scale,9,tip=ivory)
        for j in range(3):
            y=2.85+.115*j
            mirror(hide,5,[(.34,y,1.03,.087),(.47,y+.025,.893,.075),
                           (.62+j*.04,y+.04,.63,.003)],scale,7,tip=[.37,.18,.076])
        # Snarl and interlocking teeth sitting on the outside of the tapered muzzle.
        mirror(hide,5,[(.385,2.89,1.10,.012),(.449,2.82,1.18,.058),
                       (.355,2.74,1.53,.05),(.248,2.707,1.83,.035),
                       (.0,2.692,1.889,.013)],[.013,.005,.004],6)
        for j in range(6):
            x=.437-.034*j
            y=2.808-.021*j
            z=1.226+.114*j
            length=.123 if j in (1,4) else .056+.017*sin(2*j)
            mirror(hide,5 if j<3 else 6,[(x,y+.031,z,.028),(x+.019,y,z,.029),
                                          (x+.01,y-length,z-.032,.002)],ivory,6)
        # The matriarch alone wears the second swept crown and shoulder plates.
        mirror(crest,5,[(.21,3.22,.92,.155),(.29,3.52,.674,.128),
                        (.35,3.71,.35,.102),(.42,3.88,.19,.062),(.55,4.01,.055,.004)],
               scale,9,tip=[.94,.54,.17])
        for j in range(3):
            y=2.45-j*.18
            mirror(crest,8 if sign>0 else 14,
                   [(.335,y,.12,.13),(.514,y+.11,.045,.138),(.79-.05*j,y+.27,-.12,.006)],
                   scale,7,tip=[.72,.27,.05])
        for j in range(3):
            mirror(hide,10 if sign>0 else 16,
                   [(.75+.092*j,2.84+.22*j,-.46-.17*j,.062),
                    (.88+.092*j,2.91+.22*j,-.44-.17*j,.005)],scale,6,tip=ivory)
    for j,(joint,y,z) in enumerate([(4,3.11,.6),(4,2.97,.48),(4,2.77,.39),
                                   (2,2.41,.01),(2,2.23,-.13),(2,2.01,-.27),
                                   (20,1.84,-.44),(21,1.72,-.73),(22,1.42,-.97)]):
        hide.sweep(joint,[(0,y,z,.098),(0,y+.10,z-.12,.085),(0,y+.18,z-.4,.004)],
                   scale,7,tip=[.58,.19,.032])
    for j in range(6):
        y=1.56+.155*j
        z=.695+.055*sin(j*.72)
        hide.sweep(2,[(-.276,y+.054,z-.14,.012),(-.165,y,z-.023,.061),
                      (0,y-.056,z,.066),(.165,y,z-.023,.061),(.276,y+.054,z-.14,.012)],
                   [.18,.075,.026],6)
    body.append(hide.finish())
    eye=asset.doc['materials'][4]
    eye['pbrMetallicRoughness']['baseColorFactor']=[.76,.16,.012,1.]
    asset.doc['materials']=[painted('Volcanic hide',.61),painted('Brood crown',.49,.18),
                            painted('Brow',.67),eye]
    asset.doc['materials'][2]['pbrMetallicRoughness']['baseColorFactor']=scale+[1.]
    hide_texture(asset,body)
    return [[(0,body),(1,[crest.finish()])],[(2,[eyes[0]]),(3,[eyes[1]])]]


def fungaron(asset):
    # Episode I uses the Sketchfab rig selected by mmo_bossmodels, including
    # independently animated hat, tongue and brows. Keep its original UV islands.
    part=asset.groups[0][0]
    a=part[0]
    assert asset.names[7]=='Hat.001_08' and len(asset.names)<256
    x,y,z=a[POS].T
    crown=ramp(5.3,5.42,y)
    radius=np.hypot(x,z+.1)
    theta=np.arctan2(z+.1,x)
    fold=.067*np.sin(5*theta+.4*y)+.031*np.sin(11*theta-y)+.018*np.sin(17*theta)
    rim=crown*ramp(.74,1.8,radius)
    x *= 1+rim*(.13+fold)
    z += (z+.1)*rim*(.095+fold)
    y += rim*(.112*np.sin(5*theta)+.065*np.cos(9*theta))
    x += .33*ramp(6.2,9.1,y)**2
    # Bulk up the bark at his wrists, nest the eyes beneath pronounced brow ridges.
    wrist=ramp(1.2,1.7,abs(x))*ramp(2.95,2.4,y)
    x += (x-np.sign(x)*1.75)*wrist*.15
    z *= 1+wrist*.18
    eye=ramp(4.49,4.74,y)*ramp(5.4,5.18,y)*ramp(.87,.6,abs(x))*ramp(-.15,.18,z)
    z -= eye*.065
    y += .17*eye*(abs(x)-.37)
    pigment=np.tile([.61,.49,.34],(len(x),1))
    pigment += crown[:,None]*np.array([-.27,.028,.13])
    pigment *= (1-.32*ramp(5.87,5.45,y)*ramp(5.22,5.42,y))[:,None]
    pigment *= (.55+.45*ramp(0,1.2,y))[:,None]
    pigment += wrist[:,None]*np.array([-.05,.09,.1])
    pigment += eye[:,None]*np.array([.27,.31,.15])
    # Pigment broken up in object space, so islands and knuckles do not swim.
    streaks=np.array([noise.noise(Vector((u*5,v*1.5,w*5)),noise_basis='PERLIN_ORIGINAL')
                      for u,v,w in a[POS]])
    a[COL]=a[COL][:,:3]*pigment*(1+.49*streaks[:,None])*surface(part,.29,.42,.12)
    roots=Sculpt()
    bark=[.20,.115,.061]
    spores=[.49,.94,.57]
    # Bind each gill to the same blend of hat and head bones as its attachment
    # point. This preserves the cap's secondary motion during the attack.
    attachments=[]
    def grow(start,rings,color,tip,sides=6):
        begin=len(roots.points)
        roots.sweep(0,rings,color,sides,tip=tip)
        attachments.append((begin,len(roots.points),start))
    def nearest(pt):
        return np.sum((a[POS]-pt)**2,axis=1).argmin()
    for i in range(35):
        angle=2*pi*i/35
        u,v=cos(angle),sin(angle)
        rimidx=nearest((u*2.03,5.53,v*2.02-.1))
        rx,ry,rz=a[POS][rimidx]
        grow(rimidx,[(1.03*u,5.54,1.03*v-.1,.018),
                     (1.48*u,5.456,1.48*v-.1,.072),
                     (rx*.96,ry-.02,rz*.96,.024)],bark,[.83,.55,.25],5)
        if i%3 and (v<.7 or abs(u)>.46):
            h=.42+.59*(.5+.5*sin(7.37*i))
            grow(rimidx,[(rx*.94,ry+.05,rz*.94,.087),
                         (rx*.948,ry-.16,rz*.948,.056),
                         (rx*.912+.09,ry-.6*h,rz*.91,.034),
                         (rx*.935,ry-h,rz*.94,.004)],bark,spores)
    for s in [-1,1]:
        # A fan of polypores on each shoulder and a set of rough thorny gauntlets.
        for j in range(3):
            x0,y0,z0=a[POS][k:=nearest((s*(.68+.16*j),3.125-.06*j,.045))]
            size=.22-.035*j
            grow(k,[(x0,y0-.055,z0,.087),(x0+s*.065,y0+.17,z0,.047),
                    (x0+s*.125,y0+.225,z0,size),(x0+s*.125,y0+.26,z0,size*.95),
                    (x0+s*.15,y0+.345,z0,.007)],bark,spores,8)
        for j in range(4):
            x0,y0,z0=a[POS][k:=nearest((s*2.22,1.72+j*.207,.035))]
            grow(k,[(x0-s*.12,y0,z0,.13),(x0+s*.13,y0+.08,z0,.107),
                    (x0+s*.34,y0+.29,z0-.1,.009)],bark,[.81,.5,.26])
        for j in range(3):
            x0,y0,z0=a[POS][k:=nearest((s*(.3+j*.128),5.25+.032*j,.6))]
            grow(k,[(x0-s*.11,y0-.057,z0-.06,.055),(x0,y0,z0+.054,.091),
                    (x0+s*.25,y0+.13,z0-.104,.019)],bark,[.42,.29,.18])
    detail=roots.finish()
    extra=detail[0]
    for begin,end,index in attachments:
        extra[J][begin:end]=a[J][index]
        extra[W][begin:end]=a[W][index]
    # Use a neutral patch in the existing 1024px atlas for the new growth.
    extra[UV]=np.tile([721.5/1024,926.5/1024],(len(extra[POS]),1)).astype('f')
    extra['TANGENT']=np.array([(*Vector(n).orthogonal().normalized(),1.) for n in extra[NOR]],'f')
    asset.doc['materials'][0]['normalTexture']['scale']=1.12
    return [[(0,[part,detail])]]

args=sys.argv[sys.argv.index('--')+1:]
src,dest=map(Path,args[:2])
assert src.resolve()!=dest.resolve()
for key in ['heroes/hero_'+s for s in ('arcanist','berserker','ranger','vanguard')]+[
        'monsters/monster_imp','monsters/monster_imp_frost','monsters/qm/more_dragon','bosses/mycelord']:
    name=key.split('/')[-1]
    if args[2:] and name not in args[2:]: continue
    rel=key+'.glb'
    asset=Asset(src/rel)
    if name.startswith('hero_'): groups=hero(asset,name[5:])
    elif 'imp' in name: groups=imp(asset,name.endswith('_frost'))
    elif name=='more_dragon': groups=dragon(asset)
    else: groups=fungaron(asset)
    asset.save(dest/rel,groups)
