import json,struct,io,numpy as np
from PIL import Image
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class G:
    def __init__(s,f):
        b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; s.j=json.loads(b[20:20+n]); s.b=b[20+n+8:]
    def acc(s,i):
        a=s.j['accessors'][i]; v=s.j['bufferViews'][a['bufferView']]; t=np.dtype(CT[a['componentType']]); c=NC[a['type']]
        st=v.get('byteStride') or t.itemsize*c; o=v.get('byteOffset',0)+a.get('byteOffset',0)
        raw=np.frombuffer(s.b,np.uint8,count=(a['count']-1)*st+t.itemsize*c,offset=o); idx=np.arange(a['count'])[:,None]*st+np.arange(t.itemsize*c)
        r=raw[idx].copy().view(t).reshape(a['count'],c)
        if a.get('normalized'): r=np.maximum(r.astype(np.float32)/np.iinfo(t).max,-1)
        return r
    def img(s,i):
        v=s.j['bufferViews'][s.j['images'][i]['bufferView']]; o=v.get('byteOffset',0); return Image.open(io.BytesIO(s.b[o:o+v['byteLength']]))
    def mesh(s):
        p=s.j['meshes'][0]['primitives'][0]; r={k:s.acc(v) for k,v in p['attributes'].items()}; r['idx']=s.acc(p['indices']).reshape(-1,3).astype(np.int64); return r
