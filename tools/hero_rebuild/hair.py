# builds separate tapered locks over the old back sheet. returns verts, normals, uv(0..1 patch), colour, weights source index, faces
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
def field(P,F,H,res=.004):
    """back-most hair depth over (x,y), and where there is any"""
    T=P[F[H]]; w=np.random.default_rng(1).dirichlet((1,1,1),40); q=np.einsum('sk,tkj->tsj',w,T).reshape(-1,3); q=q[q[:,2]<-.055]
    x0,y0=-.46,.75; nx,ny=231,240; ix=((q[:,0]-x0)/res).astype(int); iy=((q[:,1]-y0)/res).astype(int); k=(ix>=0)&(ix<nx)&(iy>=0)&(iy<ny)
    Z=np.full((ny,nx),9.); np.minimum.at(Z,(iy[k],ix[k]),q[k,2]); return Z,x0,y0,res
def build(P,F,H,o,seed=5):
    rg=np.random.default_rng(seed); Z,x0,y0,res=field(P,F,H); has=nd.binary_opening(nd.binary_closing(Z<5,iterations=3),iterations=4)
    lb,_=nd.label(has); has=lb==np.bincount(lb[lb>0]).argmax(); ys=np.arange(Z.shape[0])*res+y0; xs=np.arange(Z.shape[1])*res+x0
    dist,ij=nd.distance_transform_edt(~((Z<5)&has),return_indices=True); Zs=nd.gaussian_filter(Z[ij[0],ij[1]],2.2)
    yt,yb=o['top'],o['bot']; Y=np.linspace(yt,yb,60); L=[];R=[]
    for y in Y:
        r=has[np.clip(int((y-y0)/res),0,len(ys)-1)]; r=np.where(r)[0]; L.append(xs[r[0]] if len(r) else np.nan); R.append(xs[r[-1]] if len(r) else np.nan)
    f=lambda v:nd.gaussian_filter1d(np.interp(np.arange(60),np.where(~np.isnan(v))[0],np.array(v)[~np.isnan(v)]),4,mode='nearest'); L,R=f(np.array(L)),f(np.array(R))
    hw=np.minimum((R-L)/2,o.get('maxw',.27)); cx=(R+L)/2*.5
    hw=np.maximum.accumulate(hw)                                            # never narrows on the way down: the old points must not pinch it
    def surf(x,y,d=0):
        g=lambda a,b:nd.map_coordinates(Zs,[(b-y0)/res,(a-x0)/res],order=1,mode='nearest'); z=g(x,y); e=.012; nx=(g(x+e,y)-g(x-e,y))/(2*e); ny=(g(x,y+e)-g(x,y-e))/(2*e); n=np.stack([nx,ny,-np.ones_like(nx)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True); return np.stack([x,y,z],-1)+n*np.asarray(d)[...,None],n
    V=[];N=[];UV=[];C=[];FA=[];nv=0
    SEC=np.array([(-1,-.10),(-.62,.62),(0,1.),(.62,.62),(1,-.10),(0,-.42)])
    def lock(s,y1,y2,w,d0,d1,curl,sway,shade,seg,flip):
        nonlocal nv
        t=np.linspace(0,1,seg+1); t=t**.92; y=y1+(y2-y1)*t; yc=np.clip(y,yb+.01,yt); HW=np.interp(-yc,-Y,hw); CX=np.interp(-yc,-Y,cx)
        ph=s*1.6; x=CX+s*HW*(1-.05*t)+sway*np.sin(t*5.2+ph)*t+curl*flip*np.sin(np.clip((t-.58)/.42,0,1)**1.4*2.5)
        d=d0+(d1-d0)*np.sin(np.minimum(t*1.35,1)*np.pi/2)+.030*np.clip((t-.74)/.26,0,1)**2*(1 if curl else .4)
        p,n=surf(x,np.maximum(y,yb-.02),d); p[:,1]=y; n[:,1]*=.35; n/=np.linalg.norm(n,axis=1,keepdims=True)
        p=nd.gaussian_filter1d(p,1.0,axis=0,mode='nearest'); n=nd.gaussian_filter1d(n,1.2,axis=0,mode='nearest')
        T=np.gradient(p,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); B=np.cross(T,n); B/=np.linalg.norm(B,axis=1,keepdims=True); n=np.cross(B,T)
        a=np.interp(t,[0,.10,.34,.60,.78,.91,1],[.10,.55,.95,1.,.80,.42,.012])*w; hh=a*.34
        k=len(SEC); q=p[:,None]+B[:,None]*(SEC[None,:,0,None]*a[:,None,None])+n[:,None]*(SEC[None,:,1,None]*hh[:,None,None])
        nn=B[:,None]*(SEC[None,:,0,None]*.62)+n[:,None]*np.array([.35,.9,1.,.9,.35,-1.])[None,:,None]; nn/=np.linalg.norm(nn,axis=2,keepdims=True)
        V.append(q.reshape(-1,3)); N.append(nn.reshape(-1,3)); u=(SEC[:,0]*.5+.5); hgt=np.clip((yt-y)/(yt-yb),0,1)
        UV.append(np.stack([np.broadcast_to(u,(seg+1,k)),np.broadcast_to(hgt[:,None],(seg+1,k))],2).reshape(-1,2)); sd=np.array([.70,1,1.03,1,.70,.55]); C.append(np.clip(np.broadcast_to(sd,(seg+1,k))*shade*(1-.18*np.clip(.12-t,0,1)[:,None]/.12),0,1).reshape(-1))
        i=np.arange(seg)[:,None]*k+np.arange(k); j=np.arange(seg)[:,None]*k+(np.arange(k)+1)%k
        FA.append(np.concatenate([np.stack([i,j,i+k],2),np.stack([j,j+k,i+k],2)]).reshape(-1,3)+nv); nv+=(seg+1)*k
    n1=o.get('n1',9); jit=lambda a:rg.uniform(-a,a)
    end=lambda s:yb-.030*(1-abs(s))+.085*max(0,abs(s)-.45)
    for i in range(n1+1):                                                   # under layer, darker, fills the gaps
        s=(i/n1*2-1)*.96; lock(s,yt-.03,end(s)+.020+jit(.012),.046,.003,.001,.026,.004,.66,16,np.sign(s) or 1)
    for i in range(n1):                                                     # the big locks
        s=((i+.5)/n1*2-1)*.98; lock(s,yt+jit(.006),end(s)+(-.018 if i%2 else .022)+jit(.008),.053*(1.04-.20*abs(s)),.006,.015+(.004 if i%2 else 0),.040*(.7+.6*abs(s)),.006,1. if i%2 else .93,24,np.sign(s+.01))
    for i,(s,a) in enumerate(((-.72,.05),(-.34,.10),(.12,.06),(.46,.12),(.80,.04))):   # a few slim ones riding on top
        lock(s,yt-a,end(s)+.055+jit(.02),.0165,.004,.027,.036,.010,1.02,20,1 if i%2 else -1)
    return np.concatenate(V),np.concatenate(N),np.concatenate(UV),np.concatenate(C),np.concatenate(FA),dict(yt=yt,yb=yb)
OPT={'vanguard':dict(top=1.505,bot=.985),'arcanist':dict(top=1.56,bot=.965),'ranger':dict(top=1.49,bot=.955),'berserker':dict(top=1.46,bot=.935)}
if __name__=='__main__':
    import sys; sys.path.insert(0,'reb'); from glb import G; c=sys.argv[1]; m=G(f'wt/lake/public/assets/models/heroes/hero_{c}.glb').mesh(); P,F=m['POSITION'],m['idx']; H=np.load(f'reb/{c}_seg.npz')['H']
    v,n,u,cc,f,i=build(P,F,H,OPT[c]); print(c,'verts',len(v),'tris',len(f),v.min(0),v.max(0))
    T=f'C:/Users/Desmond/AppData/Local/Temp/claude/s/921802740378/scratchpad/reb/{c}_paint.png' if len(sys.argv)>2 else f'C:/Users/Desmond/AppData/Local/Temp/claude/s/921802740378/scratchpad/ag2/tex/{c}_1.png'
    qc=P[F].mean(1); old=H&(qc[:,2]<-.10)&(qc[:,1]<i['yb']+.13); hc={'vanguard':(.80,.58,.28),'arcanist':(.62,.56,.75),'ranger':(.12,.07,.045),'berserker':(.16,.05,.04)}[c]
    np.savez(f'reb/w_{c}.npz',n=2,V0=P,F0=F[~old],U0=m['TEXCOORD_0'],T0=T,V1=v,F1=f,N1=n,T1='',C1=hc)
