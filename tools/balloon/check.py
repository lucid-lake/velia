"""Check the exported assets with stock Python, without starting Blender."""
import json
import math
import struct
from pathlib import Path


def check(name, limit):
    d = Path('renders/balloon',name+'.glb').read_bytes()
    magic, version, size, length, kind = struct.unpack_from('<4sIII4s',d)
    assert (magic,version,size,kind) == (b'glTF',2,len(d),b'JSON')
    doc = json.loads(d[20:20+length])
    data = memoryview(d)[28+length:]

    def read(index):
        a = doc['accessors'][index]
        v = doc['bufferViews'][a['bufferView']]
        fmt = {5123:'H',5126:'f',5121:'B',5125:'I'}[a['componentType']]
        item = struct.Struct('<'+{'SCALAR':'1','VEC3':'3','VEC4':'4'}[a['type']]+fmt)
        off = v.get('byteOffset',0)+a.get('byteOffset',0)
        return [item.unpack_from(data,off+i*v.get('byteStride',item.size)) for i in range(a['count'])]

    assert len(doc['meshes']) == 2 and not doc.get('images')
    assert {n['name'] for n in doc['nodes']} == {name,'Envelope.'+name,'Gondola.'+name}
    tris = 0
    ys = []
    for mesh in doc['meshes']:
        primitive, = mesh['primitives']
        attr = primitive['attributes']
        pos, norm, colors = [read(attr[k]) for k in ('POSITION','NORMAL','COLOR_0')]
        assert len(pos) == len(norm) == len(colors)
        assert all(math.isfinite(x) for p in pos for x in p)
        assert all(abs(math.hypot(*n)-1)<.001 for n in norm)
        assert len(set(colors)) >= 2
        indices = read(primitive['indices'])
        assert len(indices)%3 == 0 and max(indices)[0] < len(pos)
        tris += len(indices)//3
        ys.extend(p[1] for p in pos)
    assert abs(min(ys)) < .001 and 26.29 < max(ys) < 26.6
    assert 0 < tris <= limit
    print(name,tris,'triangles,',len(d),'bytes')


for level,budget in [('near',18000),('mid',4000),('far',400)]:
    check(level,budget)
