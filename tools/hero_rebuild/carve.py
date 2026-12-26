# keeps the old hair, rounds it, and carves locks that run up from the curls already at its hem
import numpy as np
from scipy import ndimage as nd
from scipy.signal import find_peaks
import hair
class Locks:
    def __init__(s,P,F,H,yt,yb,seed=3):
        Z,s.x0,s.y0,s.r=hair.field(P,F,H); s.yt,s.yb=yt,yb; has=Z<5; lb,_=nd.label(nd.binary_closing(has,iterations=2)); has&=lb==np.bincount(lb[lb>0]).argmax()
        ys=np.arange(Z.shape[0])*s.r+s.y0; xs=np.arange(Z.shape[1])*s.r+s.x0; s.Y=np.linspace(yt,yb+.12,50); L=[];R=[]
        for y in s.Y:
            q=np.where(has[int((y-s.y0)/s.r)])[0]; L.append(xs[q[0]]); R.append(xs[q[-1]])
        g=lambda v:nd.gaussian_filter1d(np.array(v),4,mode='nearest'); s.hw=np.maximum.accumulate(np.minimum((g(R)-g(L))/2,.27)); s.cx=(g(L)+g(R))/4
        low=np.where(has.any(0),ys[has.argmax(0)],9.); k=np.abs(xs)<s.hw[-1]; e=np.where(low<5,low,yb+.15); e=nd.gaussian_filter1d(e,1.); pk,_=find_peaks(e[k],prominence=.018); up=xs[k][pk]          # notches between the curls
        s.cut=np.sort((up-s.cx[-1])/s.hw[-1]); rg=np.random.default_rng(seed); s.cut=np.concatenate([[-1.12],s.cut[np.abs(s.cut)<1.02],[1.12]])
        c=[s.cut[0]]
        for a in s.cut[1:]:
            m=int(np.ceil((a-c[-1])/.36)); c+= [c[-1]+(a-c[-1])*(j+1)/m for j in range(m)] if m>1 else [a]
        s.cut=np.array(c); s.tone=rg.uniform(.90,1.05,len(s.cut)+1); print('notches',np.round(up,3),'locks',len(s.cut)-1)
    def at(s,p):
        y=np.clip(p[:,1],s.yb+.12,s.yt); hw=np.interp(-y,-s.Y,s.hw); cx=np.interp(-y,-s.Y,s.cx); t=np.clip((s.yt-p[:,1])/(s.yt-s.yb),0,1); u=(p[:,0]-cx)/hw+.030*np.sin(t*7+p[:,0]*9)*t
        i=np.clip(np.searchsorted(s.cut,u)-1,0,len(s.cut)-2); a,b=s.cut[i],s.cut[i+1]; v=np.clip((u-a)/(b-a),0,1); return i,v,t,hw*(b-a)        # which lock, 0..1 across it, 0..1 down it, its width
    def shape(s,p):
        i,v,t,w=s.at(p); x=2*v-1; amp=np.interp(t,[0,.16,.45,1],[0,.0025,.0085,.0100]); h=np.sqrt(np.clip(1-x*x,0,1)); slope=-x*np.interp(t,[0,.12,.4,1],[0,.35,.85,1.]); return amp*(h-.62),slope
    def paint(s,p,col):
        i,v,t,w=s.at(p); e=np.minimum(v,1-v)*w; k=np.interp(t,[0,.10,.35,1],[0,.25,.8,1.]); lw=np.interp(t,[0,.3,1],[.0008,.0016,.0026]); m=1-k*.50*np.exp(-(e/lw)**2)-k*.17*np.exp(-(e/(lw*4.5))**2); m*=1+(s.tone[i]-1)*k
        v2=v*3+.35*np.sin(i*2.1)+.25*np.sin(t*6+i); f=np.abs(v2-np.round(v2))*w/3; m*=1-k*.16*np.exp(-(f/.0011)**2)*np.sin(np.clip((t*1.7+i*.37)%1,0,1)*np.pi); return col*m[:,None]
def pn(P,N,F,sel,attrs):
    """split the chosen triangles in four, bowed out along their normals so the outline is round"""
    E=np.concatenate([F[sel][:,[0,1]],F[sel][:,[1,2]],F[sel][:,[2,0]]]); E=np.sort(E,1); q,inv=np.unique(E,axis=0,return_inverse=True); inv=inv.ravel(); a,b=q[:,0],q[:,1]; d=P[b]-P[a]
    mid=(P[a]+P[b])/2+np.clip(((d*N[b]).sum(1)[:,None]*N[b]-(d*N[a]).sum(1)[:,None]*N[a])/8,-.006,.006); nm=N[a]+N[b]; nm/=np.maximum(np.linalg.norm(nm,axis=1,keepdims=True),1e-6)
    # edges shared with an unsplit triangle stay straight
    key=lambda e:np.round((P[e[:,0]]+P[e[:,1]])*5e3).astype(int); o=np.sort(np.concatenate([F[~sel][:,[0,1]],F[~sel][:,[1,2]],F[~sel][:,[2,0]]]),1); S=set(map(tuple,key(o))); flat=np.array([tuple(x) in S for x in key(q)]); mid[flat]=((P[a]+P[b])/2)[flat]
    n=len(P); m=sel.sum(); i0,i1,i2=inv[:m]+n,inv[m:2*m]+n,inv[2*m:]+n; f=F[sel]; nf=np.concatenate([np.stack([f[:,0],i0,i2],1),np.stack([i0,f[:,1],i1],1),np.stack([i2,i1,f[:,2]],1),np.stack([i0,i1,i2],1)])
    return np.concatenate([P,mid]),np.concatenate([N,nm]),np.concatenate([F[~sel],nf]),[x(a,b) for x in attrs]
