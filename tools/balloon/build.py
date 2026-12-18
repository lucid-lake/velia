"""Build the Sierra balloon in metres. The basket floor is the local origin."""
import bpy
import math
import sys
from pathlib import Path
from mathutils import Vector

cos, sin, pi = math.cos, math.sin, math.pi
out = Path('renders/balloon').resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
palette = {
    'linen':'FFF2CD', 'poppy':'C42A32', 'ochre':'F7AD36', 'lake':'267C99', 'night':'112E4A',
    'rope':'46382A', 'steel':'849198', 'willow':'BF7A37', 'reed':'D99B51', 'hide':'58311D',
    'jacket':'254861', 'skin':'BA7851'
}


def color(code):
    return tuple(((c / 255 + .055) / 1.055)**2.4 for c in bytes.fromhex(code)) + (1,)


materials = {}
for name, code in palette.items():
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color(code)
    mat.use_nodes = True
    bs = mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = mat.diffuse_color
    bs.inputs['Roughness'].default_value = .72
    if name == 'steel':
        bs.inputs['Metallic'].default_value = .78
        bs.inputs['Roughness'].default_value = .34
    materials[name] = mat


for name in ['linen','ochre','lake','night','poppy']:
    mat = materials[name].copy()
    mat.name = 'seam_'+name
    c = tuple(x*.68 for x in mat.diffuse_color[:3]) + (1,)
    mat.diffuse_color = c
    mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = c
    materials[mat.name] = mat


class Part:
    def __init__(self):
        self.v, self.faces, self.slots = [], [], []

    def ring(self, points):
        start = len(self.v)
        self.v.extend(points)
        return list(range(start, len(self.v)))

    def join(self, a, b, slot):
        for i in range(len(a)):
            j = (i+1) % len(a)
            self.faces.append((a[i], a[j], b[j], b[i]))
            self.slots.append(slot(i) if callable(slot) else slot)

    def cap(self, ring, slot):
        self.faces.append(tuple(ring))
        self.slots.append(slot)

    def tube(self, a, b, radius, slot, n=6, end=None):
        axis = (Vector(b)-Vector(a)).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        dirs = [u*cos(2*pi*i/n) + v*sin(2*pi*i/n) for i in range(n)]
        lo, hi = [self.ring([Vector(p)+r*d for d in dirs]) for p,r in ((a,radius),(b,end or radius))]
        self.join(lo, hi, slot)
        self.cap(lo[::-1], slot)
        self.cap(hi, slot)

    def finish(self, name, parent):
        m = bpy.data.meshes.new(name)
        m.from_pydata(self.v, [], self.faces)
        assert not m.validate(), name
        keys = list(dict.fromkeys(self.slots))
        for k in keys:
            m.materials.append(materials[k])
        for f,k in zip(m.polygons, self.slots, strict=True):
            f.material_index = keys.index(k)
            f.use_smooth = len(f.vertices) == 4
        m.update()
        assert all(f.area > 1e-10 for f in m.polygons)
        ob = bpy.data.objects.new(name, m)
        scene.collection.objects.link(ob)
        ob.parent = parent
        return ob


def polar(r, a, z):
    return (r*cos(a), r*sin(a), z)


# Radius at each station, starting at the fire-resistant skirt. The widest part
# sits above the midpoint. The shoulder rolls continuously into the crown vent.
profile = [(3.55,1.05),(4.45,1.38),(5.1,1.74),(7,3.54),(9,5.26),(11,6.75),(13,7.92),
           (15,8.76),(17,9.24),(18.6,9.35),(20,9.22),(21.5,8.8),(23,8.03),(24,7.23),
           (25,6.12),(25.8,4.72),(26.3,3.17),(26.52,1.88),(26.58,1.12)]


def radius(z):
    for (h,r),(k,s) in zip(profile, profile[1:]):
        if z <= k:
            return r + (s-r)*(z-h)/(k-h)
    return profile[-1][1]


def envelope(root, level):
    part = Part()
    n = [192,64,16][level]
    # Colour is assigned to the band above each cut. Alternating pointed panels
    # are sewn into the mesh so the pattern survives a texture-free export.
    cuts = [(3.55,0,'night'),(4.45,0,'ochre'),(4.65,0,'poppy'),(5.1,0,'night'),
            (7,0,'night'),(8,0,'lake'),(8.4,0,'night'),(9,0,'night'),(10,0,'night'),
            (11,0,'lake'),(11.35,0,'night'),(12,0,'night'),(12.5,0,'night'),
            (13,1,'linen'),(13.4,1,'lake'),(14.4,1,'linen'),(15.5,1,'poppy'),
            (15.85,1,'linen'),(18,0,'linen'),(18.6,0,'linen'),(20,0,'linen'),
            (21,2,'ochre'),(21.4,2,'poppy'),(23,0,'poppy'),(24,0,'poppy'),
            (25,0,'poppy'),(25.8,0,'poppy'),(26.3,0,'linen'),(26.52,0,'night'),(26.58,0,'night')]
    if level == 1:
        cuts = [c for i,c in enumerate(cuts) if i not in (7,11,12,18,28)]
    if level == 2:
        cuts = [(3.55,0,'night'),(8,0,'night'),(13,1,'linen'),
                (13.4,1,'lake'),(14.4,1,'linen'),(15.5,1,'poppy'),(15.9,1,'linen'),(18.6,0,'linen'),
                (21,0,'poppy'),(23,0,'poppy'),(25,0,'poppy'),(26.3,0,'poppy')]
    last = None
    for h,shape,slot in cuts:
        points = []
        for i in range(n):
            a = 2*pi*i/n
            # Eight snow peaks and twelve sun rays.
            shift = (0, 1.85*abs(math.remainder(a*4/pi,1)*2), .85*cos(12*a))[shape]
            z = h + shift
            puff = 0 if level == 2 else (.025*abs(sin(12*a))**.55 - .015)
            points.append(polar(radius(z)*(1+puff),a,z))
        ring = part.ring(points)
        if last:
            part.join(last,ring,previous)
            if level == 0:
                # Shallow folded seams trace each load tape without a texture.
                for index in range(0,n,8):
                    seam = []
                    for row in (last,ring):
                        x,y,z = part.v[row[index]]
                        a = 2*pi*index/n
                        seam.append(part.ring([polar(math.hypot(x,y)+.032,a+d,z) for d in (-.004,.004)]))
                    part.faces.append((*seam[0],*reversed(seam[1])))
                    part.slots.append('seam_'+previous)
        last,previous = ring,slot
    part.cap(last, 'night')
    return part.finish('Envelope.'+root.name, root)


def basket(root,level):
    part = Part()
    def rim(z,s):
        return part.ring([(s*x,s*y,z) for x,y in
                          [(1,.55),(.85,.7),(-.85,.7),(-1,.55),(-1,-.55),(-.85,-.7),(.85,-.7),(1,-.55)]])
    ring = rim(0,.89)
    part.cap(ring[::-1],'hide')
    rows = [(.09,.91,'hide')]
    for j in range(1, 17 if level == 0 else 2):
        t = j/16 if level == 0 else 1
        rows.append((.09+.94*t,.91+.085*t+.008*(j%2),'reed' if j%2 else 'willow'))
    rows += [(1.05,1.025,'hide'),(1.14,1.025,'hide'),(1.17,.94,'hide'),(1.1,.91,'hide'),(.13,.81,'willow')]
    for z,s,k in rows:
        nxt = rim(z,s)
        part.join(ring,nxt,k)
        ring = nxt
    part.cap(ring,'hide')
    for x in (-1,1):
        for y in (-1,1):
            foot = (.86*x,.59*y,1.13)
            top = (.61*x,.44*y,2.43)
            part.tube(foot,top,.047,'night',6)
            part.tube(top,(-top[0],top[1],2.43) if x*y>0 else (top[0],-top[1],2.43),.032,'steel')
            a = math.atan2(y,x)
            for offset in ([-.52,0,.52] if level == 0 else [0]):
                part.tube(top,polar(1.04,a+offset,3.56),.012 if level==0 else .02,'rope',4)
            if level == 0:
                part.tube((.78*x,.55*y,.05),foot,.036,'hide')
    for x in (-.25,.25):
        part.tube((x,0,2.24),(x,0,2.66),.119,'steel',10,.17)
        if level == 0:
            for i in range(5):
                z = 2.47+.042*i
                part.tube((x,0,z),(x,0,z+.029),.175,'rope',10)
            part.tube((x,0,2.31),(x,-.44,2.43),.022,'steel')
    if level == 0:
        for side in (-1,1):
            for x in (-.65,-.28,.28,.65):
                part.tube((x*.91,side*.64,.075),(x,side*.704,1.06),.023,'hide')
            for y in (-.31,0,.31):
                part.tube((side*.91,y*.91,.075),(side*.998,y,1.06),.022,'hide')
            for x in (-.46,.46):
                part.tube((x-.11,side*.692,.88),(x+.11,side*.692,.88),.039,'hide')
            part.tube((side*.59,.43,2.43),(side*.25,0,2.32),.022,'steel')
    part.finish('Gondola.'+root.name,root)


def distant(root):
    p = Part()
    p.tube((0,0,0),(0,0,1.2),.9,'willow',4,1.06)
    for x in (-1,1):
        p.tube((.74*x,0,1.1),(.95*x,0,3.62),.055,'night',3)
    p.finish('Gondola.far',root)


def export_asset(root):
    # Keep editable material slots in the .blend. Bake flat dyes into glTF
    # corner colours on a disposable copy for one primitive per moving part.
    saved = []
    bpy.ops.object.select_all(action='DESELECT')
    root.select_set(True)
    for ob in root.children:
        saved.append((ob, ob.data))
        mesh = ob.data.copy()
        ob.data = mesh
        attr = mesh.color_attributes.new(name="Dye",type="BYTE_COLOR",domain="CORNER")
        for face in mesh.polygons:
            rgba = mesh.materials[face.material_index].diffuse_color
            for i in face.loop_indices:
                attr.data[i].color = rgba
        mesh.materials.clear()
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out/(root.name+'.glb')), use_selection=True,
                              export_format='GLB', export_extras=True, export_yup=True,
                              export_materials='NONE', export_vertex_color='ACTIVE',
                              export_active_vertex_color_when_no_material=True)
    for ob, original in saved:
        reusable = ob.data
        ob.data = original
        bpy.data.meshes.remove(reusable)


roots = []
for level,name in enumerate(['near','mid','far']):
    root = bpy.data.objects.new(name,None)
    scene.collection.objects.link(root)
    roots.append(root)
    envelope(root,level)
    if level == 2:
        distant(root)
    else:
        basket(root,level)
    triangles = sum(len(f.vertices)-2 for ob in root.children for f in ob.data.polygons)
    print('BALLOON', name, triangles, flush=True)
    assert triangles <= [18000,4000,400][level]
    export_asset(root)
for root in roots[1:]:
    for ob in root.children:
        ob.hide_render = ob.hide_viewport = True

# A neutral inspection scene. Lighting and camera stay out of the game meshes.
def aim(ob, target):
    ob.rotation_euler = (Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()


world = bpy.data.worlds.new('Sky')
scene.world = world
world.use_nodes = True
tree = world.node_tree
bg = tree.nodes.get('Background')
bg.inputs[0].default_value = (.52,.67,.93,1)
bg.inputs[1].default_value = .68
light = bpy.data.lights.new('Morning',type='SUN')
light.energy = 4.2
light.angle = .12
light.color = (1,.81,.59)
sun = bpy.data.objects.new('Morning',light)
scene.collection.objects.link(sun)
sun.location = (-20,-19,19)
aim(sun,(0,0,0))
cam = bpy.data.objects.new('Review',bpy.data.cameras.new('Review'))
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = 'ORTHO'
cam.location = (18,-40,8)
cam.data.ortho_scale = 30
aim(cam,(0,0,13.3))
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 5
scene.cycles.use_denoising = True
scene.render.resolution_percentage = 100
scene.render.resolution_x = 960
scene.render.resolution_y = 1200
scene.render.image_settings.file_format = 'PNG'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.render.filepath = '//hero.png'
scene.render.use_persistent_data = False
bpy.context.view_layer.objects.active = roots[0]
scene.render.use_file_extension = True
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'sierra.blend'),compress=True)


def render(name):
    scene.render.filepath = str(out/(name+'.png'))
    bpy.ops.render.render(write_still=True)


if '--review' in sys.argv:
    render('hero')
    scene.render.resolution_x, scene.render.resolution_y = 1440,720
    cam.location = (0,-50,8)
    aim(cam,(0,0,13.3))
    cam.data.ortho_scale = 66
    for root,x in zip(roots,(-22,0,22)):
        root.location.x = x
        for ob in root.children:
            ob.hide_render = False
    render('levels')
