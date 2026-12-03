# Pack the granite boulders (tools/boulders/bake_lods.py's LODs of Poly Haven's CC0 Namaqualand boulder scans) for v2:
#   v2/assets/boulders/granite.gbm.gz   the meshes: per variant its height and three LODs (int16 positions / 20000, int8 normals,
#                                       uint16 UVs into the atlas's column, uint16 indices), little-endian, 4-byte aligned
#   v2/assets/boulders/granite.webp     the detail atlas, one 256 x 256 grey column a variant: the scan's own grain and cracks (its
#                                       luminance, stretched to its 5-95 % range) times its baked occlusion; the colour is the
#                                       shader's (the park's pale grey granite), never the scan's brown
#   python3 -I tools/boulders/pack.py <scan dir> <lod dir> [--check]
import sys, os, json, glob, gzip, struct, io
import numpy as np
from PIL import Image
SRC, LOD = sys.argv[1], sys.argv[2]
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'v2/assets/boulders'); os.makedirs(OUT, exist_ok=True)
T = 256
names = sorted(os.path.basename(p)[:-5] for p in glob.glob(os.path.join(LOD, 'namaqualand_boulder_0*.json')))
V = len(names)
buf = io.BytesIO(); buf.write(b'GBM1'); buf.write(struct.pack('<II', V, 3))
atlas = np.zeros((T, T * V), np.float32)
for i, n in enumerate(names):
    J = json.load(open(os.path.join(LOD, n + '.json')))
    buf.write(struct.pack('<f', J['height']))
    for L in J['lods']:
        p = np.array(L['pos'], np.float64).reshape(-1, 3); nr = np.array(L['nrm'], np.float64).reshape(-1, 3)
        uv = np.clip(np.array(L['uv'], np.float64).reshape(-1, 2), 0, 1); ix = np.array(L['idx'], np.uint16)
        uv[:, 0] = (i + uv[:, 0] * (T - 2) / T + 1 / T) / V   # its column in the atlas, a texel in from the edges
        nv, ni = len(p), len(ix)
        buf.write(struct.pack('<II', nv, ni))
        buf.write(np.round(p * 20000).clip(-32767, 32767).astype('<i2').tobytes())
        n4 = np.zeros((nv, 4), np.int8); n4[:, :3] = np.round(nr * 127).clip(-127, 127); buf.write(n4.tobytes())
        buf.write(np.round(uv * 65535).astype('<u2').tobytes())
        buf.write(ix.astype('<u2').tobytes())
        if ni % 2: buf.write(b'\0\0')
    d = Image.open(glob.glob(os.path.join(SRC, n, 'textures', '*_diff_1k.jpg'))[0]).convert('RGB').resize((T, T), Image.LANCZOS)
    a = Image.open(glob.glob(os.path.join(SRC, n, 'textures', '*_arm_1k.jpg'))[0]).convert('RGB').resize((T, T), Image.LANCZOS)
    rgb = np.asarray(d, np.float32) / 255; lum = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    lo, hi = np.percentile(lum, [5, 95]); g = np.clip((lum - lo) / max(hi - lo, 1e-3), 0, 1)
    ao = np.asarray(a, np.float32)[:, :, 0] / 255
    atlas[:, i * T:(i + 1) * T] = (0.45 + 0.55 * g) * (0.35 + 0.65 * ao)
mesh = gzip.compress(buf.getvalue(), 9, mtime=0)
img = io.BytesIO(); Image.fromarray(np.round(atlas * 255).astype(np.uint8), 'L').save(img, 'WEBP', quality=82, method=6)
targets = { 'granite.gbm.gz': mesh, 'granite.webp': img.getvalue() }
if '--check' in sys.argv:
    bad = [k for k, b in targets.items() if not os.path.exists(os.path.join(OUT, k)) or open(os.path.join(OUT, k), 'rb').read() != b]
    print('stale: ' + ', '.join(bad) if bad else 'ok: the shipped boulders are a fresh pack'); sys.exit(1 if bad else 0)
for k, b in targets.items(): open(os.path.join(OUT, k), 'wb').write(b)
print(V, 'variants;', ', '.join(f'{k} {len(b):,} B' for k, b in targets.items()))
