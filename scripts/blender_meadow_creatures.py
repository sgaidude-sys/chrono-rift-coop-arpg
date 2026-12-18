"""Blender 5.2. Bake from the 1255829 public/assets/models snapshot.
blender -b --factory-startup --python-exit-code 1 -P scripts/blender_meadow_creatures.py -- SOURCE DEST
One skinned primitive per creature. All detail is baked, with no runtime shader patches.
"""
from pathlib import Path
from math import sin, cos, pi
import struct
import sys
import zlib
import numpy as np
from mathutils import Vector, noise
from mathutils.kdtree import KDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blender_characters import (Asset, Sculpt, POS, NOR, UV, J, W, COL, painted,
                                combine, ramp, curve_hide, surface)


def material(asset, kind, packed=False):
    # Repeatable relief. All baked creatures share a shader configuration.
    # The small patch at UV (0,0) is flat white for irises and teeth.
    n = 72
    y, x = np.mgrid[:n, :n] / n
    rng = np.random.default_rng(24)
    def layer(freq):
        phase = rng.uniform(-pi,pi,4)
        return sum(np.sin(2*pi*(i*x+j*y)+k) for (i,j),k in zip(
            [(freq,1),(-2,freq),(freq,freq-1),(1-freq,freq+1)],phase))*.25
    marbling = .55*layer(2)+.3*layer(5)+.15*layer(11)
    grain = layer(22)
    # A periodic field of irregular cells. Smaller capillaries border each cell.
    u=x*9+.28*layer(2)
    v=y*9+.31*layer(3)
    jitter=rng.uniform(.17,.83,(9,9,2))
    ix,iy=np.floor(u).astype(int),np.floor(v).astype(int)
    nearest,second=np.full_like(u,9.),np.full_like(u,10.)
    for a in (-1,0,1):
        for b in (-1,0,1):
            dx,dy=jitter[(iy+a)%9,(ix+b)%9].transpose(2,0,1)
            d=np.hypot(u-ix-b-dx,v-iy-a-dy)
            second=np.minimum(second,np.maximum(nearest,d))
            nearest=np.minimum(nearest,d)
    vein=1-ramp(.005,.12,second-nearest)
    pore=1-ramp(.03,.39,nearest)
    if kind=='viper':
        # Overlapping rows, offset half a scale and periodic on both axes.
        dx=x*4+.035*layer(3)
        dy=y*5+.038*layer(2)
        row=np.floor(dy)
        def shield(step):
            u=(dx+.5*(row+step))%1-.5
            v=dy-row-step
            d=np.hypot(1.98*u,.97*v)
            return (1-ramp(.77,1.,d))*(.95-.45*d)*(.55+.45*ramp(-.12,.45,v))
        height=np.maximum(shield(0),shield(1))+.035*grain
        field=.60+.36*ramp(.035,.47,height)+.15*marbling+.05*grain
    elif kind=='plumage':
        vane=np.sin(2*pi*(x*5+.64*np.abs(np.sin(pi*y))+.13*layer(3)))
        field=.85+.084*vane+.18*marbling+.068*grain
        height=.10*vane+.13*grain
    elif kind=='fur':
        tuft=np.sin(2*pi*(7*x+.37*layer(2)-2*y))
        field=.86+.11*tuft+.075*marbling
        height=.13*tuft+.05*grain
    elif kind=='weave':
        thread=np.sin(2*pi*(20*x+20*y))*np.cos(2*pi*(20*x-20*y))
        field=.87+.09*thread+.164*marbling
        height=.14*thread+.11*grain
    elif kind=='bark':
        streaks=np.sin(2*pi*(12*x+2*layer(2)))
        field=.85+.12*streaks+.18*marbling+.07*grain
        height=.19*streaks+.22*grain-.15*vein
    elif kind=='ice':
        field=.89+.15*marbling+.09*grain-.14*vein
        height=-.31*vein+.16*marbling+.09*grain
    elif kind=='mist':
        field=.85+.23*marbling+.08*grain
        height=.28*marbling+.16*grain
    elif kind=='chitin':
        field=.87+.14*marbling+.08*grain-.16*vein
        height=.18*pore-.25*vein+.13*grain
    elif kind=='frog':
        field=.87+.22*marbling+.12*grain+.12*pore-.11*vein
        height=pore*.78+.21*grain-.09*vein
    elif kind=='wasp':
        field=.85+.16*marbling+.08*grain-.21*vein
        height=.38*pore+.07*grain-.22*vein
    else:
        field=.83+.16*marbling+.08*grain+.13*pore-.21*vein
        height=.56*pore+.09*grain-.22*vein+.21*marbling
    # Let cel shadows describe the planes. Reserve a little more relief
    # for the overlapping scales than for feather, enamel or cloth.
    field=.931+(field-.85)*(.48 if kind=='viper' else .29)
    height*=.69 if kind=='viper' else .47
    slope=lambda axis: np.roll(height,1,axis)-np.roll(height,-1,axis)
    normals=np.stack((slope(1),slope(0),np.ones_like(field)),axis=2)
    normals/=np.linalg.norm(normals,axis=2,keepdims=True)
    center=np.minimum(x,1-x)**2+np.minimum(y,1-y)**2<.001
    field[center]=1
    normals[center]=[0,0,1]
    def chunk(tag,data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    asset.source_images=[]
    asset.doc['images']=[]
    for arr in [field[:,:,None]*np.ones(3),.5+.5*normals]:
        pixels=np.rint(255*np.clip(arr,0,1)).astype('u1')
        if packed:
            # Restrict the height gradient palette without changing the flat patch.
            if not asset.doc['images']:
                pixels=pixels[:,:,0]
            else:
                pixels=((pixels.astype('i4')+4)//8*8).clip(0,255).astype('u1')
        raw=b''.join(b'\0'+line.tobytes() for line in pixels)
        png=(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,0 if pixels.ndim==2 else 2,0,0,0))+
             chunk(b'IDAT',zlib.compress(raw,9))+chunk(b'IEND',b''))
        asset.doc['images'].append(dict(bufferView=asset.view(png),mimeType='image/png'))
    asset.doc['textures']=[dict(source=0),dict(source=1)]
    region='Whisperwood' if kind in ('viper','plumage','chitin') else 'Meadow'
    mat=painted(region+' '+kind,.58,.14 if kind in ('wasp','chitin') else .03)
    mat['pbrMetallicRoughness']['baseColorTexture']=dict(index=0)
    mat['normalTexture']=dict(index=1,scale=.62)
    asset.doc['materials']=[mat]


def project(part, freq):
    # Choose the least foreshortened plane for each triangle. Share vertices
    # within each chart only when position, joint ids and weights all agree.
    a,f=part
    p,q,r=a[POS][f.reshape(-1,3)].transpose(1,0,2)
    axis=np.abs(np.cross(q-p,r-p)).argmax(1).repeat(3)
    signature=np.column_stack([axis,a[POS][f],a[J][f],a[W][f]])
    _,first,reindex=np.unique(signature,axis=0,return_index=True,return_inverse=True)
    ids=f[first]
    merged={k:v[ids] for k,v in a.items()}
    colors=np.zeros((len(ids),3))
    np.add.at(colors,reindex.ravel(),a[COL][f])
    merged[COL]=colors/np.bincount(reindex.ravel())[:,None]
    x,y,z=merged[POS].T
    axis=axis[first]
    merged[UV]=np.column_stack([np.where(axis==0,z,x),np.where(axis==1,z,y)])*freq
    return merged,reindex.ravel()


def prepare(part):
    a,f=part
    # Smooth duplicated vertices across old flat face boundaries.
    _,weld=np.unique(a[POS].round(5),axis=0,return_inverse=True)
    weld=weld.ravel()
    normals=np.zeros((weld.max()+1,3))
    np.add.at(normals,weld,a[NOR])
    normals=normals[weld]
    normals/=np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1.e-7)
    a[NOR]=.22*a[NOR]+.78*normals
    a[NOR]/=np.maximum(np.linalg.norm(a[NOR],axis=1,keepdims=True),1.e-7)
    a[COL]=a[COL][:,:3]*surface(part,.21,.43,.04)
    return a,f


def eye(tool, bone, center, angle, size, pink, sides=26):
    # Nested orbital folds, shadowed socket and a radial iris with a slit pupil.
    cx,cy,cz=center
    rings=[(1.28,-.51,[.025,.015,.01]),(1.16,-.24,[.084,.053,.024]),
           (1.06,-.06,[.24,.061,.046] if pink else [.15,.19,.055]),
           (.94,.0,[.095,.024,.019] if pink else [.068,.081,.019]),
           (.82,-.04,[.009,.005,.007]),(.72,-.014,[.018,.008,.004]),
           (.54,.044,[.28,.056,.004]),(.435,.091,[.84,.274,.018]),
           (.31,.134,[.94,.53,.078]),(.23,.163,[.006,.006,.003]),(0,.175,[.004,.003,.002])]
    for i,(r,depth,col) in enumerate(rings):
        base=len(tool.points)
        for k in range(sides):
            t=k*2*pi/sides
            u=r*cos(t)*(1 if i<8 else .55 if i==8 else .36)
            v=r*sin(t)*(.60 if i<6 else .72 if i<8 else .98)
            if i<4: v+=.04*sin(5*t)+.035*cos(3*t)
            v+=.26*u*np.sign(angle)-.105*abs(u)**2
            w=depth-.20*u*u
            tool.points.append((cx+size*(u*cos(angle)+w*sin(angle)),cy+v*size,
                                cz+size*(w*cos(angle)-u*sin(angle))))
            tool.joints.append((bone,0,0,0))
            tool.shades.append(np.array(col)*(.87+.13*cos(t*7)))
            if i:
                j=base+k
                h=base+(k+1)%sides
                tool.faces.extend((j-sides,h-sides,j))
                if i<len(rings)-1: tool.faces.extend((h-sides,h,j))


def slime(asset,pink):
    body=asset.groups[0][0]
    if pink: body=curve_hide(body)
    a,f=prepare(body)
    x,y,z=a[POS].T
    # Spread the contact and pull the upper mass in to suggest weight.
    foot=1-ramp(.12,.67,y)
    x*=1+.21*foot-.07*ramp(1.,1.9,y)
    z*=1+.13*foot
    y-=.075*ramp(.62,1.83,y)
    var=np.array([noise.noise(Vector(v*1.48),noise_basis='PERLIN_ORIGINAL') for v in a[POS]])
    shade=ramp(-.4,.5,var+.21*(y-.84))[:,None]
    dark,bright=([.121,.011,.079],[.53,.086,.168]) if pink else ([.015,.081,.062],[.144,.367,.108])
    a[COL]*=np.array(dark)*(1-shade)+np.array(bright)*shade
    a[COL]*=(1-.44*foot)[:,None]
    skull=Sculpt()
    if pink:
        for sign in (-1,1):
            eye(skull,2,(sign*.391,1.13,.831),sign*.40,.30,True)
    else:
        eye(skull,1,(.013,.89,1.044),0,.493,False)
    lens=skull.finish()
    x0,y0,z0=lens[0][POS].T
    lens[0][UV]=np.column_stack([x0+.17*z0,y0+.22*z0])*1.62
    lens[0][UV][np.arange(len(x0))%(26*11)>=26*4]=0
    # Uneven pustules grow out of the actual surface. Copy that surface's
    # skin weights, so the protrusions squash with the original animation.
    bumps=Sculpt()
    rng=np.random.default_rng(17 if pink else 12)
    anchors=[]
    for i in rng.permutation(len(x)):
        q=a[POS][i]
        if y[i]<.28 or (z[i]>.40 and abs(x[i])<.71 and .43<y[i]<1.44):continue
        if any(np.linalg.norm(q-a[POS][k])<.29 for _,_,k in anchors):continue
        normal=Vector(a[NOR][i]).normalized()
        if normal.y < -.4: continue
        axis=Vector(q)
        radius=rng.uniform(.045,.137)
        j=len(bumps.points)
        if pink:
            rings=[(-.54,.58),(.16,1.),(.75,.87),(1.14,.52),(1.27,.015)]
            base,tip=[.105,.016,.046],[.71,.158,.057]
        else:
            rings=[(-.65,.83),(.11,.97),(.59,.61),(1.49,.15),(1.93,.01)]
            base,tip=[.047,.046,.014],[.42,.28,.085]
        bumps.sweep(1,[(*tuple(axis+normal*h*radius-Vector((0,0,.19*h*h*radius))),radius*r) for h,r in rings],base,6,tip=tip)
        anchors.append((j,len(bumps.points),i))
        if len(anchors)>=24:break
    growth=bumps.finish()
    for begin,end,index in anchors:
        for k in [J,W]:growth[0][k][begin:end]=a[k][index]
    x0,y0,z0=growth[0][POS].T
    growth[0][UV]=np.column_stack([x0+.47*z0,y0+.36*z0])*1.27
    material(asset,'ooze' if pink else 'slime')
    return combine(asset,0,[(0,[project(body,1.25),lens,growth])])

def frog(asset):
    parts=asset.groups[0]
    for j,part in enumerate(parts):
        a,f=prepare(part)
        x,y,z=a[POS].T
        if j==0:
            # Olive mottling, paired dorsolateral stripes and a dark eye mask.
            spots=np.array([noise.noise(Vector((u*1.9,v*1.7,w*1.66)),noise_basis='PERLIN_ORIGINAL')
                            for u,v,w in a[POS]])
            t=ramp(-.26,.28,spots)[:,None]
            pigment=(1-t)*[.019,.082,.064]+t*[.147,.288,.081]
            stripe=np.exp(-((abs(x+.011)-.32-.039*np.sin(z*6))/.065)**2)*ramp(.64,1.29,y)
            pigment+=stripe[:,None]*[.312,.189,.042]
            cheek=ramp(.24,.57,abs(x))*ramp(.27,.86,z)*ramp(1.55,1.26,y)
            pigment*=1-cheek[:,None]*.52
            a[COL]*=pigment
        elif j==1: a[COL]*=[.48,.29,.11]
        else:
            a[UV]=np.zeros((len(x),2))
            a[COL]*=[.55,.175,.018] if j==2 else [.003,.002,.002]
    ridges=Sculpt()
    head=asset.names.index('Head')
    for s in [-1,1]:
        def arch(rings,color,tip):
            ridges.sweep(head,[(s*x-.011,y,z,r) for x,y,z,r in rings],color,8,tip=tip)
        arch([(.235,1.31,1.225,.008),(.311,1.405,1.144,.066),(.411,1.445,1.006,.078),
              (.489,1.42,.877,.052),(.531,1.36,.732,.004)],[.068,.075,.028],[.215,.173,.037])
        arch([(.075,1.018,1.671,.005),(.269,1.014,1.539,.021),(.444,1.008,1.329,.025),
              (.541,1.008,1.092,.023),(.557,1.05,.925,.009)],[.029,.024,.013],[.042,.031,.02])
    bumps=Sculpt()
    a=parts[0][0]
    placed=[]
    for i in np.random.default_rng(19).permutation(len(a[POS])):
        q=Vector(a[POS][i]); normal=Vector(a[NOR][i])
        if q.z>.86 or q.y<.58 or normal.y<.59:continue
        if any((q-v).length<.14 for v in placed): continue
        placed.append(q)
        r=.023+.022*abs(sin(i))
        bumps.sweep(0,[(*tuple(q+normal*h*r),w*r) for h,w in [(-.54,.86),(.24,1.),(.66,.02)]],
                    [.042,.047,.017],6,tip=[.28,.213,.051])
        if len(placed)==40:break
    detail=bumps.finish()
    tree=KDTree(len(a[POS]))
    for i,pos in enumerate(a[POS]):tree.insert(pos,i)
    tree.balance()
    indices=[tree.find(q)[1] for q in detail[0][POS]]
    for k in [J,W]:detail[0][k]=a[k][indices]
    for p in [ridges.finish(),detail]:
        p[0][UV]=np.zeros((len(p[0][POS]),2),'f')
        parts.append(p)
    for i in range(4):
        parts[i]=project(parts[i],1.4 if i<2 else 0)
    material(asset,'frog')
    return [[(0,parts)]]


def wasp(asset):
    parts=asset.groups[0]
    for j,part in enumerate(parts):
        a,f=prepare(part)
        x,y,z=a[POS].T
        if j==0:
            # Amber bands fade to rusty orange underneath the carapace.
            a[COL]*=np.array([.392,.124,.014])+ramp(.25,.46,abs(z))[:,None]*[.35,.221,.041]
        elif j==1:
            a[COL]*=[.028,.017,.045]
            a[COL][(x>.94)&(y>2.76)&(abs(z)>.35)]*=[.39,1.19,1.51]
        elif j==2:
            a[COL]*=[.212,.297,.295]
            a[UV]=np.column_stack((x+z*.21,y+.6*abs(z)))*.58
        else: a[COL]*=[.37,.071,.013]
    plates=Sculpt()
    for s in [-1,1]:
        def blade(bone,rings,base,tip):
            plates.sweep(asset.names.index(bone),[(x,y,z*s,r) for x,y,z,r in rings],base,7,tip=tip)
        blade('Head',[(1.306,2.67,.259,.056),(1.476,2.61,.219,.079),
                      (1.599,2.58,.147,.045),(1.68,2.628,.037,.002)],[.064,.03,.017],[.33,.155,.04])
        blade('Head',[(1.473,2.935,.181,.015),(1.364,3.114,.293,.048),
                      (1.105,3.213,.354,.052),(.92,3.194,.376,.005)],[.174,.078,.017],[.038,.021,.017])
        for j in range(3):
            blade('Thorax',[(.437-.165*j,3.03,.053,.072),(.39-.165*j,3.125,.084,.058),
                            (.236-.165*j,3.245,.139,.004)],[.055,.036,.015],[.40,.162,.024])
    p=plates.finish()
    p[0][UV]=np.zeros((len(p[0][POS]),2),'f')
    parts.append(p)
    for i in (0,1,3):
        parts[i]=project(parts[i],1.18)
    material(asset,'wasp')
    return [[(0,parts)]]


def main():
    src,dest=map(Path,sys.argv[sys.argv.index('--')+1:])
    assert src.resolve()!=dest.resolve()
    for name,bake in [('blob_greenblob',lambda a:slime(a,False)),
                      ('blob_pinkblob',lambda a:slime(a,True)),
                      ('basic_frog',frog),('basic_wasp',wasp)]:
        rel=Path('monsters/qm')/(name+'.glb')
        asset=Asset(src/rel)
        asset.save(dest/rel,bake(asset))


if __name__=='__main__':
    main()
