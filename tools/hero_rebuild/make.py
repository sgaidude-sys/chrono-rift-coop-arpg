import sys,io,json,struct,copy,numpy as np; sys.path.insert(0,'reb')
from glb import G; import hair; from PIL import Image; from scipy.spatial import cKDTree; from scipy import ndimage as nd
c=sys.argv[1]; R='wt/lake/public/assets/models/heroes/'; import os
src=f'reb/orig_{c}.glb'; 
if not os.path.exists(src): open(src,'wb').write(open(R+f'hero_{c}.glb','rb').read()); open(f'reb/orig_{c}_surf.webp','wb').write(open(R+f'surf/hero_{c}.webp','rb').read())
g=G(src); m=g.mesh(); P,N,U,F=m['POSITION'].copy(),m['NORMAL'].copy(),m['TEXCOORD_0'],m['idx']; J,W,C=m['JOINTS_0'],m['WEIGHTS_0'],m['COLOR_0'].copy(); H=np.load(f'reb/{c}_seg.npz')['H']; S=2048
import carve
yt,yb=hair.OPT[c]['top'],hair.OPT[c]['bot']; P0=P.copy(); LK=carve.Locks(P,F,H,yt,yb); q=P[F].mean(1)
# calmer normals: folds shade as one shape, hard armour edges stay
_,w=np.unique(np.concatenate([np.round(P0/2e-4),np.round(N*6)],1).astype(int),axis=0,return_inverse=True); w=w.ravel(); n=w.max()+1; f=w[F]; a=np.zeros((n,3)); np.add.at(a,w,N); a/=np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1e-9)
E=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); E=np.concatenate([E,E[:,::-1]])
for _ in range(5):
    d=np.einsum('ij,ij->i',a[E[:,0]],a[E[:,1]]); s=a*1.0; np.add.at(s,E[:,0],a[E[:,1]]*np.clip((d-.45)/.3,0,1)[:,None]*.35); a=s/np.linalg.norm(s,axis=1,keepdims=True)
head=(P0[:,1]>yt*.945)&(P0[:,2]>-.03); N=np.where(head[:,None],N,a[w])
# the back hair: rounded, then carved
_,wp=np.unique(np.round(P/2e-4).astype(int),axis=0,return_inverse=True); wp=wp.ravel(); hs_=np.zeros((wp.max()+1,3)); fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); sel=H&(q[:,2]<-.085)&(q[:,1]<yt+.02)&(q[:,1]>yb-.08)&(np.abs(q[:,0])<.32)
for t in range(3): np.add.at(hs_,wp[F[sel][:,t]],fn[sel])
hs_/=np.maximum(np.linalg.norm(hs_,axis=1,keepdims=True),1e-12); hvx=np.zeros(len(P),bool); hvx[F[sel].ravel()]=True; Ns=np.where(hvx[:,None],hs_[wp],N); Ns=np.where((Ns*N).sum(1,keepdims=True)<0,-Ns,Ns)
WB=np.zeros((len(P),53)); [np.add.at(WB,(np.arange(len(P)),J[:,t]),W[:,t]) for t in range(4)]
def mixw(a,b):
    B=(WB[a]+WB[b])/2; top=np.argsort(-B,1)[:,:4]; tw=np.take_along_axis(B,top,1); tw/=tw.sum(1,keepdims=True); tq=np.round(tw*255).astype(int); tq[:,0]+=255-tq.sum(1); return top,tq
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
f0=wp[F]; e0=np.concatenate([f0[:,[0,1]],f0[:,[1,2]]]); lab_=connected_components(coo_matrix((np.ones(len(e0)),(e0[:,0],e0[:,1])),(wp.max()+1,)*2),False)[1][f0[:,0]]; plates=np.zeros(len(F),bool)
for l_ in np.unique(lab_):
    t_=lab_==l_; y_=P[F[t_].ravel()][:,1]
    if 130<=t_.sum()<=185 and y_.min()>1.2: plates|=t_
print('plate tris',plates.sum()); sel=sel|plates
P1,N1,F,(U2,C2,JW,O2)=carve.pn(P,Ns,F,sel,[lambda a,b:(U[a]+U[b])/2,lambda a,b:(C[a]+C[b])/2,mixw,lambda a,b:hvx[a]&hvx[b]])
hv1=np.concatenate([hvx,O2]); face=np.clip((-N1[:,2]+.25)/.5,0,1)*hv1; h,sl=LK.shape(P1); lat=np.stack([np.ones(len(P1)),np.zeros(len(P1)),np.zeros(len(P1))],1); lat-=N1*(lat*N1).sum(1,keepdims=True); lat/=np.maximum(np.linalg.norm(lat,axis=1,keepdims=True),1e-6)
P1=P1+N1*(h*face)[:,None]; N1=N1-lat*(sl*face)[:,None]; N1/=np.linalg.norm(N1,axis=1,keepdims=True)
paint=np.asarray(Image.open(f'reb/{c}_paint.png').convert('RGB')).astype(np.float32).copy(); B2=np.load(f'reb/{c}_at2048.npz'); kk=B2['t']>=0; pos=B2['p'][kk]; cm=np.asarray(Image.open(f'reb/{c}_class.png'))[kk]; z=cm==5; col=paint[kk]
RAMP={'vanguard':((226,190,126),(250,228,178),.75)}.get(c)
if RAMP:
    t=np.clip((1.62-pos[z][:,1])/.62,0,1)[:,None]; lum=col[z]@np.array([.3,.59,.11]); m=nd.gaussian_filter1d(lum,1).mean(); tgt=(np.array(RAMP[0])*(1-t)+np.array(RAMP[1])*t)*np.clip(lum/m,.6,1.12)[:,None]; col[z]=col[z]*(1-RAMP[2])+tgt*RAMP[2]
bk=z&(pos[:,2]<-.085)&(np.abs(pos[:,0])<.32)&(pos[:,1]<yt+.02); col[bk]=LK.paint(pos[bk],col[bk]); paint[kk]=col; ij=nd.distance_transform_edt(~kk,return_distances=True,return_indices=True); pad_=(~kk)&(ij[0]<7); paint[pad_]=paint[ij[1][0][pad_],ij[1][1][pad_]]
b=io.BytesIO(); Image.fromarray(np.clip(paint,0,255).astype(np.uint8)).save(b,'WEBP',quality=82,method=6); img={0:g.b[(o:=g.j['bufferViews'][g.j['images'][0]['bufferView']]).get('byteOffset',0):][:o['byteLength']],1:b.getvalue(),2:g.b[(o:=g.j['bufferViews'][g.j['images'][2]['bufferView']]).get('byteOffset',0):][:o['byteLength']]}
open(R+f'surf/hero_{c}.webp','wb').write(open(f'reb/{c}_surf.webp','rb').read())
nP=P1.astype(np.float32); nN=N1; nU=np.concatenate([U,U2]); nJ=np.concatenate([J,JW[0]]).astype(np.uint8); nW=np.concatenate([np.round(W*255).astype(int),JW[1]]).astype(np.uint8); nC=np.concatenate([C,C2]); nF=F
used=np.unique(nF); mp=np.full(len(nP),-1); mp[used]=np.arange(len(used)); nF=mp[nF]; nP,nN,nU,nJ,nW,nC=[x[used] for x in (nP,nN,nU,nJ,nW,nC)]
j=copy.deepcopy(g.j); bin_=bytearray(); bv=[]; pr=j['meshes'][0]['primitives'][0]; A=pr['attributes']
def add(d,**k):
    while len(bin_)%4: bin_.append(0)
    bv.append(dict(buffer=0,byteOffset=len(bin_),byteLength=len(d),**k)); bin_.extend(d); return len(bv)-1
pad=lambda a:np.concatenate([a,np.zeros((len(a),1),a.dtype)],1)
new={A['POSITION']:(nP,5126,False,12,'VEC3'),A['NORMAL']:(pad(np.round(np.clip(nN,-1,1)*127).astype(np.int8)),5120,True,4,'VEC3'),A['TEXCOORD_0']:(np.round(np.clip(nU,0,1)*65535).astype(np.uint16),5123,True,4,'VEC2'),A['JOINTS_0']:(nJ,5121,False,4,'VEC4'),A['WEIGHTS_0']:(nW,5121,True,4,'VEC4'),A['COLOR_0']:(pad(np.round(np.clip(nC,0,1)*255).astype(np.uint8)),5121,True,4,'VEC3')}
ob=g.j['bufferViews']; ac=[]
for i,x in enumerate(j['accessors']):
    if i in new:
        d,ct,nm,st,ty=new[i]; y=dict(bufferView=add(d.tobytes(),byteStride=st,target=34962),componentType=ct,count=len(d),type=ty); 
        if nm: y['normalized']=True
        if i==A['POSITION']: y['min']=nP.min(0).tolist(); y['max']=nP.max(0).tolist()
    elif i==pr['indices']: y=dict(bufferView=add(nF.astype(np.uint16).tobytes(),target=34963),componentType=5123,count=int(nF.size),type='SCALAR')
    else:
        d=g.acc(i); y=dict(x); o=ob[x['bufferView']]; y['bufferView']=add(np.ascontiguousarray(d).astype(np.float32).tobytes()); y.pop('byteOffset',None); assert x['componentType']==5126
    ac.append(y)
j['accessors']=ac
for i,x in enumerate(j['images']): x['bufferView']=add(img[i])
j['bufferViews']=bv; j['buffers']=[dict(byteLength=len(bin_))]; js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); 
while len(bin_)%4: bin_.append(0)
out=struct.pack('<III',0x46546C67,2,28+len(js)+len(bin_))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bin_),0x004E4942)+bytes(bin_)
open(R+f'hero_{c}.glb','wb').write(out); print(c,'verts',len(nP),'tris',len(nF),'kB',len(out)//1024,'was',os.path.getsize(src)//1024,{k:len(x)//1024 for k,x in img.items()})
