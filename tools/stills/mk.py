# stills: write a spec from a base spec and a JSON patch (q and cam merged): python3 mk.py base.json out.json '{"name":..,"q":{..},"cam":{..}}'
import json, sys
b = json.load(open(sys.argv[1])); p = json.loads(sys.argv[3])
for k, v in p.items():
    if k in ('q', 'cam') and isinstance(v, dict): b[k] = {**b[k], **v}
    else: b[k] = v
for k in [k for k, v in b['q'].items() if v is None]: del b['q'][k]
json.dump(b, open(sys.argv[2], 'w'), indent=1)
