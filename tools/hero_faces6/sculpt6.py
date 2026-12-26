# Heroine faces, version 6. One adult female head (the game's own Lyra) is the anatomy; each heroine gets it bent to her
# own eye line, mouth, neck and hair, then her own bones. blender -b --python sculpt6.py -- <old faces4.json> <out.json>
import json,sys,base64,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
A=sys.argv[sys.argv.index('--')+1:];OLD=json.load(open(A[0]))
H=np.load('lyra_head.npz');b=BVHTree.FromPolygons([Vector(v) for v in H['V']],H['T'].tolist())
S=lambda a,b,x:(lambda u:u*u*(3-2*u))(np.clip((np.asarray(x,float)-a)/(b-a),0,1));G=lambda a,s:np.exp(-(a/s)**2)
def pchip(X,Y,x):
    X=np.asarray(X,float);Y=np.asarray(Y,float);h=np.diff(X);d=np.diff(Y)/h;m=np.empty_like(Y);m[0]=d[0];m[-1]=d[-1]
    for i in range(1,len(X)-1):m[i]=0 if d[i-1]*d[i]<=0 else (h[i]+h[i-1])*3/((2*h[i]+h[i-1])/d[i-1]+(h[i]+2*h[i-1])/d[i])
    x=np.asarray(x,float);i=np.clip(np.searchsorted(X,x)-1,0,len(X)-2);t=(x-X[i])/h[i]
    r=(2*t**3-3*t**2+1)*Y[i]+(t**3-2*t**2+t)*h[i]*m[i]+(-2*t**3+3*t**2)*Y[i+1]+(t**3-t**2)*h[i]*m[i+1]
    return np.where(x<X[0],Y[0]+m[0]*(x-X[0]),np.where(x>X[-1],Y[-1]+m[-1]*(x-X[-1]),r))
# ---- 1. sample one half of the head: straight rays down the face, then swinging under the jaw, then down the neck
NC=181;u_=np.linspace(0,1,NC);th=np.radians(112)*(.55*u_+.45*u_**2);R=[]
for z in np.linspace(1.716,1.575,190):R.append((z,0.))
for p in (np.sin(np.linspace(0,1,70)*np.pi/2*.999)*63)[2:]:R.append((1.575,p))
for t in np.linspace(0,1,40)[1:]:R.append((1.575-.095*t,63*(1-t)))
P=np.full((len(R),NC,3),np.nan)
for r,(z,p) in enumerate(R):
    p=np.radians(p)
    for c,t in enumerate(th):
        h=b.ray_cast(Vector((0,.02,z)),Vector((np.sin(t)*np.cos(p),-np.cos(t)*np.cos(p),-np.sin(p))))
        if h[0] is not None:P[r,c]=h[0]
print('missed rays',[(r,c) for r,c in np.argwhere(np.isnan(P[...,0]))][:12],np.isnan(P[...,0]).sum())
# the ear: carry the skin across it
for r in range(len(P)):
    x,y,z=P[r].T;w=np.isnan(x)
    if w.any():
        for i in range(3):P[r,w,i]=np.interp(np.where(w)[0],np.where(~w)[0],P[r,~w,i])
    bad=(y>.004)&(z>1.595);k=np.where(~bad)[0][-1]
    if bad.any():
        d=P[r,k]-P[r,k-6];d/=np.linalg.norm(d);d=d*.35+np.array([.04,1,0])*.65;d/=np.linalg.norm(d)
        n=np.arange(1,NC-k);P[r,k+1:]=P[r,k]+d*n[:,None]*.0032*.62
def relax(M,Y,odd,n=2500):   # smooth fill of a masked patch
    Y=Y.copy()
    for c in range(Y.shape[1]):
        w=M[:,c]
        if w.any():Y[w,c]=np.interp(np.where(w)[0],np.where(~w)[0],Y[~w,c])
    for _ in range(n):
        L=np.pad(Y,((1,1),(1,1)),mode='edge');L[:,0]=L[:,2]*(-1 if odd else 1);Y=np.where(M,(L[:-2,1:-1]+L[2:,1:-1]+L[1:-1,:-2]+L[1:-1,2:])/4,Y)
    return Y
x,y,z=P[...,0],P[...,1],P[...,2]
eye=((x-.0350)/.0240)**2+((z-1.6570)/np.where(z>1.657,.0155,.0120))**2<1
lip=((x/.0310)**4+(np.abs(z-1.5805)/.0190)**3<1)&(np.arange(len(R))[:,None]<215)
for M,k in((eye,2500),(lip,90)):
    for i in range(3):P[...,i]=relax(M,P[...,i],i==0,k)
P[:,0,0]=0;x,y,z=P[...,0],P[...,1],P[...,2]
P[...,1]-=.0062*np.clip(1-((x-.0340)/.0195)**2-((z-1.6565)/.0145)**2,0,1)**1.3      # the ball of the eye under closed skin
P[...,1]-=.0036*np.clip(1-(x/.031)**2,0,1)*np.clip(1-((z-1.5815)/.0200)**2,0,1)**.9
def blur(Y,n):
    for _ in range(n):
        L=np.pad(Y,((1,1),(1,1)),mode='edge');L[:,0]=L[:,2]*(1);Y=(L[:-2,1:-1]+L[2:,1:-1]+L[1:-1,:-2]+L[1:-1,2:]+4*Y)/8
    return Y
near=np.clip(np.maximum(1.6-((x-.0345)/.0235)**2-((z-1.657)/.0170)**2,1.6-(x/.029)**2-((z-1.5815)/.017)**2),0,1)
ne=np.clip(1.6-((x-.0345)/.0235)**2-((z-1.657)/.0170)**2,0,1);Yb=blur(P[...,1],16);P[...,1]=P[...,1]*(1-ne)+Yb*ne;ne=(S(.052,.030,x)*S(1.6045,1.5985,z)*S(1.558,1.566,z))*(np.arange(len(R))[:,None]<215);Yb=P[...,1].copy()
nn=S(.0175,.0135,x)*S(1.5985,1.6015,z)*S(1.6115,1.6085,z)*S(-.080,-.086,P[...,1]);n2=blur(Yb,60);Yb=np.where(n2<Yb,Yb*(1-.95*nn)+n2*.95*nn,Yb)     # shallower nostrils
P[...,1]=Yb;Yb=blur(P[...,1],260);P[...,1]=P[...,1]*(1-ne)+Yb*ne
np.save('half.npy',P)
WLz=np.linspace(1.548,1.712,60);WL=np.array([P[...,0][(abs(P[...,2]-q)<.004)&(P[...,1]<(.002 if q>1.572 else -.036+(q-1.548)*1.55))].max() for q in WLz]);WL=np.convolve(np.pad(WL,4,mode='edge'),np.ones(9)/9,'valid')
C=json.load(open('bones.json'));out={}
NU2,NV=49,121
for c in ('vanguard','arcanist','berserker','ranger','lyra','malakor'):
    o=OLD['faces'].get(c) or {**OLD['faces']['ranger'],'cx':0.};K={**C['all'],**C[c]};nu=OLD['nu'];g=np.frombuffer(base64.b64decode(o['d']),'<u2').reshape(-1,nu,3)/65535;lo,hi=np.array(o['lo']),np.array(o['hi']);g=lo+g*(hi-lo)
    cx,ez,mz0,bot0=OLD['faces'].get(c,OLD['faces']['ranger'])['cx'],o['ez'],o['mz'],o['bot'];mid=nu//2;e1=nu-1-OLD['side']
    yf=float(np.interp(ez+.018,g[:84,mid,2][::-1],g[:84,mid,1][::-1]))                      # her old brow: the new one must stay behind the fringe too
    mz=ez-K['mouth'];bot=mz-K['chin']
    if c not in OLD['faces']:bot0=o['bot']=round(bot-K.get('seam',.010),6)
    AX=K.get('axis',.072);nt=ez+(mz-ez)*K['tip']
    x,y,z=(P[...,i].copy() for i in range(3))
    Z=pchip([1.480,1.544,1.5665,1.583,1.604,1.618,1.656,1.686,1.716],[bot-.048,bot,mz-.0150*K['chin']/.033,mz,nt-.0086,nt,ez,ez+.0215,ez+.0425],z)
    e=(ez-Z)/(ez-mz)                                                                       # 0 at the eyes, 1 at the mouth
    f=(Z-bot)/(ez-bot)
    f0=f;W=pchip([-.6,-.05,0,.08,.18,.34,.50,.68,.85,1.,1.25,1.6],np.array([K['w'][0]-4,K['w'][0]-1.5]+K['w']+[K['w'][-1]-.6])/1000,f)
    Wl=np.interp(z,WLz,WL);inn=np.interp(e,[-.6,0,.45,.75,1.1],[.80,K['bridge'],K['nosew'],K['nosew'],.74])
    X=np.empty_like(x);mx=np.interp(e,[-.5,0,.35,.8,1.05,1.5],[.0335,K['eyex'],.0296,.0272,.0245,.0225])
    k1=np.full_like(x,.011);k2=np.full_like(x,.0325);kx=np.stack([0*x,k1,k2,Wl,Wl*1.25]);ky_=np.stack([0*x,k1*inn,np.minimum(mx,W*.80),W,W*1.22]);h=np.diff(kx,axis=0);d=np.diff(ky_,axis=0)/h
    m_=np.stack([d[0]]+[np.where(d[i-1]*d[i]>0,(h[i]+h[i-1])*3/((2*h[i]+h[i-1])/d[i-1]+(h[i]+2*h[i-1])/d[i]),0) for i in range(1,4)]+[d[3]])
    X=ky_[4]+m_[4]*(x-kx[4])
    for i in range(4):
        t=(x-kx[i])/h[i];v=(2*t**3-3*t**2+1)*ky_[i]+(t**3-2*t**2+t)*h[i]*m_[i]+(-2*t**3+3*t**2)*ky_[i+1]+(t**3-t**2)*h[i]*m_[i+1];X=np.where((x>=kx[i])&(x<=kx[i+1]),v,X)
    lowf=S(.52,.22,f);X=X*(1-lowf)+x*(K['chinr']+(K['jawr']-K['chinr'])*S(.0,.30,f))*lowf      # chin and jaw keep the shape they came with
    un=S(-.034,-.008,y)*S(1.578,1.560,z);X=X*(1-un)+x*(K['neck']/.0455)*un
    # depth
    ky=K['deep'];Y=yf+(y+.0895)*ky
    nose=np.clip(1-(X/.0155)**2,0,1)**.8*S(ez+.012,ez-.006,Z)*S(nt-.0135,nt-.0085,Z)
    cheek=np.interp(Z.ravel(),[0,1],[0,0]).reshape(Z.shape)
    # the nose stands out from the plane of the cheeks beside it; set how far
    ch=np.array([np.interp(.0165,X[r,:90],Y[r,:90]) for r in range(X.shape[0])])[:,None]
    Y=np.where(X<.0165,ch+(Y-ch)*(1+(K['nose']-1)*nose),Y)
    dX=X;dZ=Z-ez;m=Z-mz;n=Z-nt;ax=X
    Y-=K['bump']*.001*G(ax,.0045)*G(n-.021,.006)                                             # bridge
    Y-=K['cbone']*.001*G(ax-.0435,.0135)*G(dZ+.0200-.12*(ax-.0435),.0085)                       # cheekbone
    Y+=K['hollow']*.001*G(ax-.0400,.0125)*G(dZ+.0420,.0115)                                     # below it
    Y+=K['socket']*.001*G(ax-.0150,.0065)*G(dZ-.0020,.0090)                                     # inner corner of the eye
    Y+=K['tear']*.001*G(ax-.0265-.12*(dZ+.014),.0120)*G(dZ+.0145,.0042)                                              # hollow under the eye
    # lower nose: the model's nostrils melt into one soft underside, then a rounded tip and two small wings
    nb=S(.0165,.0115,ax)*S(-.0150,-.0105,n)*S(.0030,-.0012,n);Yb=blur(Y,34);Y=Y*(1-nb*.85)+Yb*nb*.85
    Y-=K['ball']*.001*np.exp(-((ax/.0046)**2+((n+.0004)/.0044)**2)**1.15)
    Y-=K['wing']*.001*np.exp(-(((ax-K['wingx'])/.0030)**2+((n+.0038)/.0036)**2)**1.3)
    tb=S(.0085,.0050,ax)*S(-.0085,-.0050,n)*S(.0075,.0040,n);Yb=blur(Y,10);Y=Y*(1-tb)+Yb*tb
    Y+=.0007*G(ax-K['wingx']-.0038,.0014)*G(n+.0025,.0040)                                       # the crease behind each wing
    Y-=K['ridge']*.001*G(ax-.0240,.0180)*G(dZ-.0175,.0055)                                      # brow
    Y-=K['chinp']*.001*G(ax,K['chinw'])*G(Z-bot-.0085,.0085)                                          # chin forward
    Y+=.0002*G(ax,.0110)*G(m+.0145,.0036)
    Y-=.0010*G(ax,.0130)*G(m,.0085)
    X+=K['angle']*.001*S(.022,.040,ax)*G(Z-(mz-.004+.35*np.clip(Y-yf-.02,0,.05)),.0085)                       # corner of the jaw
    # cheeks and jaw: one soft plane, no creases
    ck=S(.0205,.0290,ax)*S(ez-.013,ez-.022,Z)*S(bot+.006,bot+.016,Z)*(np.arange(len(X))[:,None]<205);Yb=blur(Y,240);Y=Y*(1-ck)+Yb*ck
    Y-=K['full']*.001*G(ax-.0300,.0135)*G(dZ+.0330,.0130)                                       # soft cheek
    Y-=K['low']*.001*G(ax-.0340,.0135)*G(dZ+.0500,.0175)                                       # and the fullness beside the mouth
    Y-=.0042*G(ax-.0135,.0068)*G(dZ-.0005,.0110)                                                 # the sockets are shallower than on the model
    Y-=K['sock']*.001*G(ax-.0155,.0085)*G(dZ+.0015,.0140)                                       # no dark well between the eye and the bridge
    Y-=K['under']*.001*G(ax-.0310,.0150)*G(dZ+.0165,.0075)                                      # the skin under the eye stays full
    # the nose, built instead of scanned: the plane of the face carried across, then bridge, ball and two small wings on it
    w_=np.interp(Z,[nt-.013,nt-.008,nt+.004,ez-.012,ez,ez+.014],[.0165,.0185,.0185,.0145,.0112,.0105])
    M=(X<w_)&(Z>nt-.0125)&(Z<ez+.010)&(np.arange(len(X))[:,None]<190);Yb=relax(M,Y,False,3000)
    n=Z-nt;L=max(ez+.006-nt,.02);t_=np.clip((ez+.006-Z)/L,0,1)
    hp=K['n_br']*S(0,.30,t_)+(K['n_tip']-K['n_br'])*(.55*t_+.45*t_**2.2)-K['n_dip']*np.exp(-((t_-.72)/.16)**2)      # profile down to the tip
    hp=np.where(n<0,K['n_tip']*np.clip(1-(np.clip(-n,0,1)/.0112)**1.75,0,1),hp)
    sg=np.interp(n,[-.0112,-.004,.002,.012,.026],[.0052,.0066,.0066,.0064,.0076])*K['n_w']
    hp=np.clip(hp,0,None);hn=hp*np.exp(-(np.abs(X)/(sg*1.25))**2.15)
    wg=K['n_wing']*np.exp(-(((X-K['n_wx'])/.0036)**2+((n+.0036)/.0040)**2)**1.15)
    hn=(hn**2.6+wg**2.6)**(1/2.6)
    Yn=blur(Yb-hn,9);bl=S(1.0,.82,X/w_)*S(nt-.0125,nt-.0100,Z)*S(ez+.010,ez+.002,Z);Y=np.where(M,Yb-(Yb-Yn)*bl,Y);bz=(S(.026,.021,X)*S(nt-.019,nt-.015,Z)*S(ez+.018,ez+.012,Z));Y=Y*(1-bz)+blur(Y,4)*bz
    # the pit where the bridge meets the inner corner of the eye: stretch the skin across it, softly
    pm=((X-.0160)/.0095)**2+((Z-ez+.0035)/.0125)**2;Yp=blur(relax(pm<1,Y,False,1500),14);pw=S(1.35,.55,pm)*K['pit'];Y=Y*(1-pw)+np.minimum(Y,Yp)*pw
    pw=S(1.9,1.0,pm);Y=Y*(1-pw)+blur(Y,10)*pw
    rw_=np.arange(len(X))[:,None];jw=S(.018,.030,X)*S(150,180,rw_)*S(236,212,rw_)
    X,Y,Z=(V_*(1-jw)+blur(V_,220)*jw for V_ in (X,Y,Z))
    # the neck: lofted from under the jaw to her own, round the same axis as the one she has
    r0,r1=K.get('r') or dict(vanguard=(.0346,.0338),arcanist=(.0362,.0328),berserker=(.0355,.0285),ranger=(.0350,.0275))[c]
    a=222;n=len(X)-1-a;ang=np.arctan2(X[a],AX-Y[a]);ra=np.hypot(X[a],AX-Y[a]);rg=r0+(r1-r0)*np.sin(np.clip(ang,0,np.pi/2))**2;zb=bot0-.030
    for k in range(1,n+1):
        t=k/n;q=1-(1-t)**2.2;r=ra+(rg-ra)*min(1,q*1.15);X[a+k]=r*np.sin(ang);Y[a+k]=AX-r*np.cos(ang);Z[a+k]=Z[a]+(zb-Z[a])*t**1.25
    np.savez(c+'_w.npz',X=X,Y=Y,Z=Z)
    Y=np.where(True,blur(Y,3),Y);X2=blur(X,3);X2[:,0]=0;X=X2
    if c==A[2] if len(A)>2 else False:print(np.round(X[::12,::10]*1000,1))
    # rows and columns where they are needed
    q=Z[:,0].copy();rr=np.arange(len(q));den=np.ones(len(q))+2.2*S(ez+.004,ez-.010,q)*S(nt-.012,nt-.006,q)+4.0*S(mz+.011,mz+.007,q)*S(mz-.015,mz-.010,q)+1.0*S(ez+.030,ez+.015,q)*S(ez-.03,ez-.012,q)
    ds=np.concatenate([[0],np.hypot(np.diff(Y[:,0]),np.diff(q))])+np.concatenate([[0],np.hypot(np.diff(Y[:,95]),np.diff(Z[:,95]))])*.35;cu=np.cumsum(ds*den);ri=np.interp(np.linspace(0,cu[-1],NV),cu,rr)
    u=np.linspace(0,1,NU2);ci=(NC-1)*(.78*u+.22*u**2)
    def res(M):
        a=np.stack([np.interp(ri,rr,M[:,k]) for k in range(NC)],1);return np.stack([np.interp(ci,np.arange(NC),a[k]) for k in range(NV)])
    Q=np.stack([res(X),res(Y),res(Z)],-1);Q[:,0,0]=0
    lo=Q.reshape(-1,3).min(0);hi=Q.reshape(-1,3).max(0);qv=np.round((Q-lo)/(hi-lo)*65535).astype('<u2')
    qv=np.moveaxis(qv,2,0);d=np.diff(qv.astype(np.int32),axis=2,prepend=0).astype('<i4')&65535       # differences pack better on the wire
    ew=[round(float(np.interp(v,g[:84,mid,2][::-1],(g[:84,e1,0]-cx)[::-1])),5) for v in np.linspace(bot0,ez+.04,24)]
    out[c]={**{k:v for k,v in o.items() if k!='d'},'lo':[round(float(v),6) for v in lo],'hi':[round(float(v),6) for v in hi],'ew':ew,'n':dict(mz=round(mz,6),bot=round(bot,6),nz=round(nt,6)),'d':base64.b64encode(d.astype('<u2').tobytes()).decode()}
    assert np.isfinite(Q).all(),[np.isnan(M).sum() for M in(P,X,Y,Z,W,Wl)]
    print(c,'yf',round(yf,4),'chin y',Y[np.argmin(abs(Z[:,0]-bot-.008)),0].round(4),'nose y',Y[:,0].min().round(4),'W',[round(float(X[(abs(Z-v)<.003)&(Y<.02)].max())*1000,1) for v in (ez,nt,mz,mz-.015,bot+.006)])
json.dump(dict(v=6,nu=NU2*2-1,nv=NV,faces=out),open(A[1],'w'),separators=(',',':'))
import os;print('bytes',os.path.getsize(A[1]))
