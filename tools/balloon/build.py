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
    'linen':'FFDF08', 'poppy':'DB3521', 'ochre':'EF7B17', 'lake':'D64422', 'night':'F5AF10',
    'rope':'46382A', 'steel':'849198', 'willow':'995E2C', 'reed':'B87E45', 'hide':'502619',
    'flame':'FF8220', 'jacket':'254861', 'skin':'BA7851'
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
profile = [(3.55,1.05),(4.45,1.48),(5.1,1.92),(7,3.74),(9,5.43),(11,7.02),
           (13,8.31),(15,9.26),(17,9.79),(18.6,9.92),(20,9.77),(21.5,9.38),
           (23,8.54),(24,7.58),(25,6.18),(25.8,4.68),(26.3,3.03),(26.52,1.79),(26.58,1.09)]


def radius(z):
    for (h,r),(k,s) in zip(profile, profile[1:]):
        if z <= k:
            return r + (s-r)*(z-h)/(k-h)
    return profile[-1][1]


def envelope(root, level):
    # Sixteen sewn gores. Keep the load tapes and the pressure lobes on
    # the same meridians through the two close levels. The livery follows
    # these meridians in the shader, including the reflected envelope.
    part = Part()
    n = [160,64,16][level]
    stations = [3.55,4.15,4.45,4.65,5.1,6,7,8,9,10,11,12,13,14,15,16,17,
                18,18.6,19.3,20,20.75,21.5,22.25,23,24,25,25.8,26.3,26.58]
    if level == 1:
        stations = [z for z in stations if z not in (4.15,6,18,19.3,22.25)]
    if level == 2:
        stations = [3.55,4.45,5.1,9,13,15,17,20,23,24,25,26.3]
    cuts = [(z,0,'night' if z<4.45 or z>26.3 else 'linen') for z in stations]
    last = None
    for h,shape,slot in cuts:
        points = []
        for i in range(n):
            a = 2*pi*i/n
            z = h
            pinch = min(1.0, (h-3.55)/4, (26.58-h)/2)
            swell = abs(sin(8*a))**.62
            puff = 0 if level==2 else .41*pinch*(.063*swell-.042)
            points.append(polar(radius(z)*(1+puff),a,z))
        ring = part.ring(points)
        if last:
            part.join(last,ring,previous)
            if level == 0:
                # Shallow folded seams trace each load tape without a texture.
                for index in range(0,n,10):
                    seam = []
                    for row in (last,ring):
                        x,y,z = part.v[row[index]]
                        a = 2*pi*index/n
                        seam.append(part.ring([polar(math.hypot(x,y)+.018,a+d,z) for d in (-.0028,.0028)]))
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
            part.tube(foot,top,.047,'jacket',6)
            part.tube(top,(-top[0],top[1],2.43) if x*y>0 else (top[0],-top[1],2.43),.032,'steel')
            a = math.atan2(y,x)
            for offset in ([-.52,0,.52] if level == 0 else [0]):
                part.tube(top,polar(1.04,a+offset,3.56),.012 if level==0 else .02,'rope',4)
            if level == 0:
                part.tube((.78*x,.55*y,.05),foot,.036,'hide')
    for x in (-.25,.25):
        part.tube((x,0,2.24),(x,0,2.66),.119,'steel',10,.17)
        if level == 0:
            part.tube((x,0,2.67),(x,0,3.02),.042,'flame',6,.114)
            part.tube((x,0,3.02),(x,0,3.52),.114,'flame',6,.005)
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
    if level == 0:
        # Padded uprights, stainless ferrules, burner fuel lines, braided
        # grab handles and buff hide skid patches at the woven corners.
        for side in (-1,1):
            for x in (-1,1):
                def post(z):
                    f=(z-1.13)/1.3
                    return (x*(.86-.25*f),side*(.59-.15*f),z)
                for z in (1.21,2.22,2.35):
                    part.tube(post(z),post(z+.065),.055,'steel',6)
                part.tube((x*.85,side*.601,.09),(x*.935,side*.656,1.055),.063,'hide',6)
                part.tube((x*.935,side*.656,.97),(x*.935,side*.656,1.11),.07,'rope',5)
            for x in (-.43,.43):
                pts=[(x-.14,side*.692,.86),(x-.13,side*.75,.76),
                     (x,side*.758,.73),(x+.13,side*.75,.76),(x+.14,side*.692,.86)]
                for a,b in zip(pts,pts[1:]):
                    part.tube(a,b,.021,'reed',5)
            for z in (.108,.141,.93):
                part.tube((-.78,side*(.626+.08*z),z),(.78,side*(.626+.08*z),z),.013,'rope',5)
            for x in (-.70,-.32,.32,.70):
                part.tube((x,side*.705,1.04),(x,side*.705,1.129),.021,'steel',5)
            # Regulator panel and relief line.
            part.tube((side*.25,0,2.25),(side*.25,-.21,2.25),.071,'steel',7)
            part.tube((side*.25,-.21,2.25),(side*.25,-.225,2.25),.054,'linen',7)
            line=[(side*.32,.21,2.35),(side*.49,.36,2.18),(side*.61,.42,1.9),(side*.66,.44,1.25)]
            for a,b in zip(line,line[1:]):
                part.tube(a,b,.018,'poppy',5)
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
