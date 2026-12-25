# cleaned paint goes back into the heroine models: small smudges out, edges kept, skin evened by the surface map; the old face stays as painted
import json,struct,io,sys,cv2,numpy as np,subprocess
from PIL import Image
W='../../wt/f6/';out=[]
for c in sys.argv[1:]:
    p=f'public/assets/models/heroes/hero_{c}.glb';b=subprocess.run(['git','-C',W,'show','6d00246:'+p],capture_output=True).stdout
    n=struct.unpack('<I',b[12:16])[0];j=json.loads(b[20:20+n]);bn=b[28+n:];bv=j['bufferViews']
    k=next(i for i in j['images'] if 'basecolor' in i['name'])['bufferView'];v=bv[k];o=v.get('byteOffset',0)
    src=Image.open(io.BytesIO(bn[o:o+v['byteLength']]));al=src.mode;a=np.array(src.convert('RGB'))[...,::-1].copy();N=a.shape[0]
    s=cv2.resize(cv2.imread(W+f'public/assets/models/heroes/surf/hero_{c}.webp'),(N,N));m=cv2.resize(cv2.imread(f'cut_{c}.png',0),(N,N))
    x=a
    for _ in range(5):x=cv2.bilateralFilter(x,9,26,7)
    x=cv2.addWeighted(x,.82,cv2.medianBlur(x,7),.18,0);f=x.astype(np.float32)/255;h=a.astype(np.int32)
    sk=(s[...,2]/255.)*(a.max(2)>105)*((h[...,2]-h[...,0])<120)*((h[...,2]-h[...,0])>8);sk=cv2.GaussianBlur(sk.astype(np.float32),(0,0),1.1)[...,None]
    t=(sk[...,0]>.8)&(m<40);base=np.median(f[t],axis=0);f=f*(1-sk*.92)+(base*np.clip(f.mean(2,keepdims=True)/base.mean(),.88,1.03))*sk*.92
    g=f.mean(2,keepdims=True);r=1-sk;f=np.clip(g+(f-g)*(1+.12*r),0,1);f=np.clip(f*(1+r*.05*(f.max(2,keepdims=True)>.12)),0,1)
    e=cv2.GaussianBlur((m>90).astype(np.float32),(0,0),1.5)[...,None];f=f*(1-e)+a.astype(np.float32)/255*e
    im=Image.fromarray((f*255).round().astype(np.uint8)[...,::-1]);q=io.BytesIO();im.save(q,'WEBP',quality=88,method=6);d=q.getvalue();im.save(f'clean_{c}.png')
    nb=bytearray();ov=[]
    for i,w in enumerate(bv):
        z=d if i==k else bn[w.get('byteOffset',0):w.get('byteOffset',0)+w['byteLength']]
        while len(nb)%8:nb.append(0)
        w['byteOffset']=len(nb);w['byteLength']=len(z);nb+=z
    while len(nb)%4:nb.append(0)
    j['buffers'][0]['byteLength']=len(nb);J=json.dumps(j,separators=(',',':')).encode();J+=b' '*(-len(J)%4)
    r=struct.pack('<III',0x46546C67,2,28+len(J)+len(nb))+struct.pack('<II',len(J),0x4E4F534A)+J+struct.pack('<II',len(nb),0x004E4942)+bytes(nb)
    open(W+p,'wb').write(r);print(c,al,N,'skin',(base[::-1]*255).round(),'paint',v['byteLength'],'file',len(b),'->',len(r))
