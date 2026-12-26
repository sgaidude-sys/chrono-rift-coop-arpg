import sys,time,numpy as np; sys.path.insert(0,'reb'); from glb import G; from atlas import raster; from PIL import Image
c=sys.argv[1]; g=G(f'wt/lake/public/assets/models/heroes/hero_{c}.glb'); m=g.mesh(); P,N,U,F=m['POSITION'],m['NORMAL'],m['TEXCOORD_0'],m['idx']; t0=time.time()
for S in (1024,2048):
    p,n,t=raster(P,N,U,F,S); np.savez(f'reb/{c}_at{S}.npz',p=p,n=n,t=t); print(S,(t>=0).mean(),round(time.time()-t0,1))
