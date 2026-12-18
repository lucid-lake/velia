"""Validate Busy Sky asset exports without opening a GPU device."""
from pathlib import Path
import json, math, struct

out=Path('renders/sky')


def model(path):
    d=path.read_bytes()
    magic,version,size,length,kind=struct.unpack_from('<4sIII4s',d)
    assert (magic,version,size,kind)==(b'glTF',2,len(d),b'JSON')
    doc=json.loads(d[20:20+length])
    blob=memoryview(d)[28+length:]
    def read(i):
        a=doc['accessors'][i]
        buf=doc['bufferViews'][a['bufferView']]
        off=buf.get('byteOffset',0)+a.get('byteOffset',0)
        item=struct.Struct('<'+str(dict(SCALAR=1,VEC2=2,VEC3=3,VEC4=4)[a['type']])+
                           {5126:'f',5123:'H',5125:'I',5121:'B'}[a['componentType']])
        return [item.unpack_from(blob,off+j*buf.get('byteStride',item.size)) for j in range(a['count'])]
    counts={}
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            a=p['attributes']
            positions, normals=read(a['POSITION']),read(a['NORMAL'])
            assert len(positions)==len(normals)
            assert all(math.isfinite(x) for q in positions for x in q)
            assert all(.99<math.hypot(*n)<1.01 for n in normals),mesh['name']
            ix=read(p['indices'])
            assert len(ix)%3==0 and max(ix)[0]<len(positions)
            if 'material' not in p:
                assert len(set(read(a['COLOR_0'])))>1
            counts[mesh['name']]=counts.get(mesh['name'],0)+len(ix)//3
    return sum(counts.values())


for craft,crew,limit in [('sierra','passengers',18000),('tender','deckhands',12000)]:
    n=sum(model(out/(k+'.glb')) for k in (craft,crew))
    print(craft,'with crew',n)
    assert n<=limit
for name in ('stowed','r44'):
    print(name,model(out/(name+'.glb')))
for k in ('mid','far'):
    assert model(Path('renders/balloon',k+'.glb'))<={'mid':4000,'far':400}[k]
    assert model(Path('renders/recovery','tender-'+k+'.glb'))<={'mid':3000,'far':250}[k]
assert (out/'repeat.glb').read_bytes()==(out/'r44.glb').read_bytes()
liveries=json.loads((out/'liveries.json').read_text())
assert len({(r['pilot'],r['craft']) for r in liveries})==6
for name in ('departure','tour','liveries'):
    assert (out/(name+'.blend')).stat().st_size>10000

# The public meshes are build products. Check packaged bytes, including the
# lower levels from the separate boat and envelope builds.
sources={k:out/(k+'.glb') for k in ('sierra','tender','passengers','deckhands','stowed')}
for level in ('mid','far'):
    sources['sierra-'+level]=Path('renders/balloon',level+'.glb')
    sources['tender-'+level]=Path('renders/recovery','tender-'+level+'.glb')
for name,source in sources.items():
    target=Path('v2/assets/sky',name+'.glb')
    assert target.read_bytes()==source.read_bytes(),f'{target} differs from {source}'
print('Sky assets match all nine Blender exports')
