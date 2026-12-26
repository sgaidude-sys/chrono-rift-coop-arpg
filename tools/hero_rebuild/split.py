import sys,numpy as np; sys.path.insert(0,'reb'); from glb import G; from PIL import Image
c=sys.argv[1]; g=G(f'wt/lake/public/assets/models/heroes/hero_{c}.glb'); m=g.mesh(); P,U,F=m['POSITION'],m['TEXCOORD_0'],m['idx']
M=np.asarray(Image.open(f'wt/lake/public/assets/models/heroes/surf/hero_{c}.webp').convert('RGB')).astype(float)/255; h,w=M.shape[:2]; print('mask',w,h)
s=lambda u:M[np.clip((u[:,1]*h).astype(int),0,h-1),np.clip((u[:,0]*w).astype(int),0,w-1)]
a,b,d=U[F[:,0]],U[F[:,1]],U[F[:,2]]; q=sum(s(x) for x in ((a+b+d)/3,a*.6+b*.2+d*.2,a*.2+b*.6+d*.2,a*.2+b*.2+d*.6))/4
H=(q[:,1]>.45)&(q[:,1]>q[:,0]); print('hair tris',H.sum(),'of',len(F)); np.savez(f'reb/{c}_seg.npz',H=H,q=q)
T=f'C:/Users/Desmond/AppData/Local/Temp/claude/s/921802740378/scratchpad/ag2/tex/{c}_1.png'
np.savez('reb/v0.npz',n=1,V0=P,F0=F[H],U0=U,T0=T); np.savez('reb/v1.npz',n=1,V0=P,F0=F[~H],U0=U,T0=T)
