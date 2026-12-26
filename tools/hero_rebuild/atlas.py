# atlas position / normal / triangle per texel at size S
import numpy as np
def raster(P,N,U,F,S):
    pos=np.zeros((S,S,3),np.float32); nor=np.zeros((S,S,3),np.float32); tri=np.full((S,S),-1,np.int32)
    uv=U*S-.5
    for t,(a,b,c) in enumerate(F):
        A,B,C=uv[a],uv[b],uv[c]; x0,y0=np.floor(np.minimum(np.minimum(A,B),C)).astype(int); x1,y1=np.ceil(np.maximum(np.maximum(A,B),C)).astype(int)
        x0=max(x0,0);y0=max(y0,0);x1=min(x1,S-1);y1=min(y1,S-1); d=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1])
        if abs(d)<1e-9 or x1<x0 or y1<y0: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); w1=((X-A[0])*(C[1]-A[1])-(C[0]-A[0])*(Y-A[1]))/d; w2=((B[0]-A[0])*(Y-A[1])-(X-A[0])*(B[1]-A[1]))/d; w0=1-w1-w2
        e=-1e-3; k=(w0>=e)&(w1>=e)&(w2>=e)
        if not k.any(): continue
        yy,xx=Y[k],X[k]; W=np.stack([w0[k],w1[k],w2[k]],1); pos[yy,xx]=W@P[[a,b,c]]; nor[yy,xx]=W@N[[a,b,c]]; tri[yy,xx]=t
    nor/=np.maximum(np.linalg.norm(nor,axis=2,keepdims=True),1e-6); return pos,nor,tri
