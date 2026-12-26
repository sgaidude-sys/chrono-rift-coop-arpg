import sys,time,numpy as np; from PIL import Image; from scipy.spatial import cKDTree; from scipy import ndimage as nd
c=sys.argv[1]; S=2048; t0=time.time()
def lab(a):
    a=a/255.; a=np.where(a>.04045,((a+.055)/1.055)**2.4,a/12.92); x=a@np.array([[.4122,.2119,.0883],[.5363,.6807,.2817],[.0514,.1074,.6300]]); x=np.cbrt(np.maximum(x,0)); return x@np.array([[.2105,1.9780,.0259],[.7936,-2.4286,.7828],[-.0041,.4506,-.8087]])
# class: anchor shades in the old paint
K={'vanguard':dict(skin=[(248,217,196),(245,205,190)],gold=[(185,159,122),(171,145,112),(150,128,98),(200,185,153)],dark=[(60,48,50),(95,79,77),(78,62,62)],cloth=[(250,185,60),(240,160,40),(75,76,115),(104,104,139),(140,141,166),(242,237,232),(213,209,206),(190,188,196)]),
 'arcanist':dict(skin=[(244,216,205),(236,200,190)],gold=[(174,151,142),(160,136,120),(190,165,140)],dark=[(87,62,88),(106,81,101),(70,48,72)],cloth=[(54,44,94),(65,51,103),(105,84,140),(120,97,150),(148,117,173),(225,220,232)]),
 'ranger':dict(skin=[(243,211,185),(236,198,172)],gold=[(159,141,107),(193,166,130),(140,120,86)],dark=[(68,54,48),(58,46,41),(90,71,59)],cloth=[(88,113,79),(76,100,70),(104,125,86),(123,134,92),(66,80,58)]),
 'berserker':dict(skin=[(239,196,171),(230,184,160)],gold=[(192,145,115),(160,119,92),(176,132,100)],dark=[(53,45,44),(82,55,47),(66,52,50)],cloth=[(140,49,46),(124,45,44),(153,81,68),(103,39,36),(177,87,71)])}[c]
GOLD={'vanguard':(204,158,90),'arcanist':(208,164,108),'ranger':(204,160,92),'berserker':(210,152,92)}[c]
nm=['skin','gold','dark','cloth','hair']
src=np.asarray(Image.open(f'ag2/tex/{c}_1.png').convert('RGB')).astype(np.float32)
A=np.load(f'reb/{c}_at1024.npz'); k=(A['t']>=0)&(src.min(2)<251); p=A['p'][k]; n=A['n'][k]; col=src[k]; L=lab(col)
import os
M=np.asarray(Image.open(f'reb/orig_{c}_surf.webp' if os.path.exists(f'reb/orig_{c}_surf.webp') else f'wt/lake/public/assets/models/heroes/surf/hero_{c}.webp').convert('RGB').resize((1024,1024),Image.BILINEAR)).astype(np.float32)[k]/255
d=np.stack([np.min([np.sum(((L-lab(np.array(a,float)))*np.array([.75,2.2,2.2]))**2,1) for a in K[x]],0) for x in nm[:4]],1)
pr=np.exp(-d/.0022)+1e-9; pr/=pr.sum(1,keepdims=True); hair=np.clip((M[:,1]-.4)/.2,0,1)*(M[:,1]>M[:,0]); pr=np.concatenate([pr*(1-hair[:,None]),hair[:,None]],1)
T=cKDTree(p); D,I=T.query(p,k=40,distance_upper_bound=.014,workers=-1); ok=I<len(p); I=np.where(ok,I,0); W=ok*(np.einsum('ijk,ik->ij',n[I],n)>.35)
def smooth(v,s):
    w=W*np.exp(-(D/s)**2); return np.einsum('ij,ijk->ik',w,v[I])/np.maximum(w.sum(1),1e-6)[:,None]
pr[:,1]*={'vanguard':.44}.get(c,.62); pr/=pr.sum(1,keepdims=True)
for s,e in ((.0030,1.6),(.0030,1.5),(.0034,1.)):
    pr=smooth(pr,s); pr=pr**e; pr/=pr.sum(1,keepdims=True)
cl=pr.argmax(1)
# old smudges inside the hair become hair
sb=p[::7]; hb=(cl[::7]==4).astype(float); q_=np.where((cl!=4)&(p[:,2]<.02)&(M[:,2]<.35))[0]; dd,ii_=cKDTree(sb).query(p[q_],k=90,distance_upper_bound=.05,workers=-1); ok_=ii_<len(sb); fr=(hb[np.where(ok_,ii_,0)]*ok_).sum(1)/np.maximum(ok_.sum(1),1); fx=q_[(fr>.60)&((cl[q_]==2)|(cl[q_]==1))]; print('smudges',len(fx)); cl[fx]=4; pr[fx]=np.eye(5)[4]
if len(fx):
    hh=np.where((cl==4)&(hair>.5))[0]; _,z_=cKDTree(p[hh]).query(p[fx],k=30,workers=-1); col=col.copy(); col[fx]=np.median(col[hh][z_],1); L=lab(col)
print('classes',dict(zip(nm,np.bincount(cl,minlength=5).tolist())),round(time.time()-t0))
# colour inside each part: neighbours of the same part only, so nothing bleeds over an edge
pure=np.exp(-np.min(np.stack([d[np.arange(len(cl)),np.minimum(cl,3)]]),0)/.004); pure[cl==4]=1
w=W*np.exp(-(D/.008)**2)*(cl[I]==cl[:,None])*(pure[I]+.02)*np.exp(-np.sum((L[I]-L[:,None])**2,2)/.0045); cc=np.einsum('ij,ijk->ik',w,col[I])/np.maximum(w.sum(1),1e-6)[:,None]
np.savez(f'reb/{c}_src.npz',cl=cl,cc=cc.astype(np.float32))
B=np.load(f'reb/{c}_at2048.npz'); K2=B['t']>=0; q=B['p'][K2]; qn=B['n'][K2]; D2,I2=T.query(q,k=14,workers=-1); W2=np.exp(-(D2/.0021)**2)*(np.einsum('ijk,ik->ij',n[I2],qn)>.2)+1e-9
one=np.eye(5,dtype=np.float32); W3=np.exp(-(D2/.0030)**2)*(np.einsum('ijk,ik->ij',n[I2],qn)>.2)+1e-9; P2=np.einsum('ij,ijk->ik',W3,pr[I2])/W3.sum(1)[:,None]; c2=P2.argmax(1)
w=W2*(cl[I2]==c2[:,None])+1e-12; C2=np.einsum('ij,ijk->ik',w,cc[I2])/w.sum(1)[:,None]
lum=C2@np.array([.3,.59,.11])
def tone(k,f): C2[k]=f(C2[k],lum[k][:,None])
gs=p[(cl==1)][::9]; ga=p[::9]; tg=cKDTree(gs); ta=cKDTree(ga); qq=q[c2==1]; sub=qq[::20]; bf=np.array([len(x) for x in tg.query_ball_point(sub,.028,workers=-1)])/np.maximum([len(x) for x in ta.query_ball_point(sub,.028,workers=-1)],1); _,z=cKDTree(sub).query(qq,k=1,workers=-1); broad=np.clip((bf[z]-.72)/.25,0,1)
g=c2==1; m=np.median(lum[g]); met=np.clip((M[I2[g][:,0],2]-.4)/.3,0,1)*broad; lin=(1-np.clip((M[I2[g][:,0],2]-.4)/.3,0,1))*broad; LIN=np.array({'vanguard':(196,172,136)}.get(c,tuple(.82*x for x in GOLD)))
C2[g]=(np.array(GOLD)*(1-met[:,None]*.07)*(1-lin[:,None])+LIN*lin[:,None])*np.clip(1+(lum[g]-m)/m*.55,.80,1.14)[:,None]
h=c2==3; C2[h]=np.clip(lum[h][:,None]+(C2[h]-lum[h][:,None])*1.30,0,255)
s=c2==0; m=np.median(C2[s],0); C2[s]=m+(C2[s]-m)*.45
# drawn line where trim meets cloth
top=np.sort(P2,1); gap=top[:,-1]-top[:,-2]; sec=np.argsort(P2,1)[:,-2]; ln=np.exp(-(gap/.17)**2)*((c2==1)|(sec==1))*((c2!=4)&(sec!=4)); C2*=(1-.42*ln)[:,None]
out=np.asarray(Image.open(f'ag2/tex/{c}_1.png').convert('RGB').resize((S,S),Image.BICUBIC)).astype(np.float32); old=out[K2]
face=(q[:,1]>1.40*(P:=1)*{'vanguard':1.,'arcanist':.966,'ranger':.924,'berserker':.915}[c])&(np.abs(q[:,0])<.10)&(q[:,2]>-.02)&(c2!=1); 
smud=np.zeros(len(cl),bool); smud[fx]=True; keep=(face|((c2==4)&~(smud[I2[:,:4]].any(1)))|(old.min(1)>250))[:,None]; new=np.where(keep,old,C2); out[K2]=new
ij=nd.distance_transform_edt(~K2,return_distances=True,return_indices=True); far=ij[0]; ii=ij[1]; pad=(~K2)&(far<7); out[pad]=out[ii[0][pad],ii[1][pad]]
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(f'reb/{c}_paint.png'); cm=np.zeros((S,S),np.uint8); cm[K2]=c2+1; tr=np.zeros(len(q)); tr[g]=1-lin; tm=np.zeros((S,S),np.float32); tm[K2]=tr; tm[pad]=tm[ii[0][pad],ii[1][pad]]; wm=np.asarray(Image.open(f'reb/orig_{c}_surf.webp').convert('RGB')).astype(np.float32).copy(); f4=lambda a:a.reshape(512,4,512,4).mean((1,3)); on=f4(tm); wm[...,2]=np.maximum(wm[...,2]*(1-f4(((cm>0)&(cm!=2)).astype(np.float32))),on*255); wm[...,1]*=1-on; wm[...,0]*=1-on; Image.fromarray(np.clip(wm,0,255).astype(np.uint8)).save(f'reb/{c}_surf.webp',quality=88,method=6); Image.fromarray(cm).save(f'reb/{c}_class.png')
import io; b=io.BytesIO(); Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(b,'WEBP',quality=80); print('webp kB',len(b.getvalue())//1024,round(time.time()-t0))
