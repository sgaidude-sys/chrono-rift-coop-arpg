# build_spruce_atlas.py <foliage_pine_atlas.png> <out.webp> : straightened snowy spruce boughs + bark, colour bled past the edges
from PIL import Image
import numpy as np, math, sys
src=Image.open(sys.argv[1]).convert('RGBA');k=src.width/1024
def spr(box,base,tip):
    a=math.degrees(math.atan2(tip[0]-base[0],-(tip[1]-base[1])));c=[int(v*k) for v in box];im=src.crop(c);b=((base[0]-box[0])*k,(base[1]-box[1])*k)
    D=int(1400*k);P=Image.new('RGBA',(D,D));P.paste(im,(int(D/2-b[0]),int(D/2-b[1])));P=P.rotate(a,resample=Image.BICUBIC)
    A=np.array(P)[...,3]>40;ys,xs=np.where(A);h=D//2-ys.min();w=max(D//2-xs.min(),xs.max()-D//2)
    return P.crop((D//2-w,D//2-h,D//2+w,D//2+int(4*k))).resize((248,248),Image.LANCZOS)
T=Image.new('RGBA',(512,512))
S=[spr((370,585,690,955),(408,598),(655,940)),spr((680,570,980,955),(757,942),(905,585)),spr((360,75,665,460),(435,448),(598,88))]
for s,(x,y) in zip(S,((4,4),(260,4),(4,260))):T.paste(s,(x,y))
rng=np.random.default_rng(3);n=np.zeros((256,252))
for f,a in((6,.5),(14,.3),(40,.25)):
    g=rng.random((max(2,f//5+2),f));n+=a*np.array(Image.fromarray((g*255).astype('uint8')).resize((252,256),Image.BICUBIC))/255
n=(n-n.min())/(n.max()-n.min());bk=np.stack([70+70*n,54+56*n,44+46*n,255+0*n],-1).astype('uint8');T.paste(Image.fromarray(bk),(260,256))
a=np.array(T).astype(np.float32);rgb,al=a[...,:3].copy(),a[...,3]/255
g=rgb.mean(-1,keepdims=True);sn=np.clip((rgb.min(-1,keepdims=True)-120)/70,0,1);rgb=(g+(rgb-g)*(.72+.1*sn))*(.80+.22*sn)
def bl(M,s):
    n=max(2,512//s);return np.array(Image.fromarray(M).resize((n,n),Image.BOX).resize((512,512),Image.BICUBIC))
P=rgb*(al>.6)[...,None];w=(al>.6).astype(np.float32);acc,aw=P.copy(),w.copy()
for s in(3,8,24,80):
    w2=bl(w,s);p2=np.stack([bl(P[...,i].copy(),s) for i in range(3)],-1);f=aw<.03;acc[f]=p2[f];aw[f]=w2[f]
c=np.where((al>.6)[...,None],rgb,acc/np.maximum(aw,1e-3)[...,None])
Image.fromarray(np.concatenate([np.clip(c,0,255),a[...,3:]],-1).astype('uint8')).save(sys.argv[2],quality=84,method=6,exact=True)
