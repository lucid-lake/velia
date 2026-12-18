"""Twin-hull balloon tender. Metres, waterline at zero, positive Y toward bow in Blender."""
import bpy
import sys
from math import cos, sin, pi
from mathutils import Vector
from pathlib import Path

out = Path('renders/recovery').resolve()
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
DECK = 1.12
LAND = (0,-2.2,DECK+.05)
palette = dict(blue='12344C', white='F8F6E9', deck='A6B0AE', black='202F35', window='163B4E',
               stripe='198997', rescue='EB592E', trim='B3C5C8', gold='EDA840', green='15986D',
               rubber='384752', pad='536369', oak='BA8050', reflection='39667A')
mats = []
for name,hexcode in palette.items():
    m = bpy.data.materials.new(name)
    m.diffuse_color = tuple(((v/255+.055)/1.055)**2.4 for v in bytes.fromhex(hexcode))+(1,)
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = m.diffuse_color
    shader.inputs['Roughness'].default_value = .23 if name in ('window','reflection','trim') else .58
    shader.inputs['Metallic'].default_value = .7 if name == 'trim' else .04
    mats.append(m)


class Boat:
    def __init__(self, level):
        self.v, self.f, self.k = [], [], []
        self.level = level

    def face(self, ids, k):
        self.f.append(tuple(ids))
        self.k.append(list(palette).index(k))

    def loft(self, rings, slots, end=None):
        n = len(rings[0])
        prev = None
        for j,row in enumerate(rings):
            assert len(row) == n
            ids = list(range(len(self.v),len(self.v)+n))
            self.v.extend(row)
            if prev is None:
                self.face(ids[::-1],slots[0])
            else:
                for i in range(n):
                    b = (i+1)%n
                    self.face((prev[i],prev[b],ids[b],ids[i]),slots[j-1])
            prev = ids
        self.face(prev,end or slots[-1])

    def box(self,x,y,z,w,l,h,k,c=0):
        a,b=w/2,l/2
        xy = [(-a,-b),(a,-b),(a,b),(-a,b)] if c==0 else [
            (-a+c,-b),(a-c,-b),(a,-b+c),(a,b-c),(a-c,b),(-a+c,b),(-a,b-c),(-a,-b+c)]
        self.loft([[(x+i,y+j,z+s*h/2) for i,j in xy] for s in (-1,1)],[k])

    def pipe(self,a,b,r,k='trim',n=5):
        d=(Vector(b)-Vector(a)).normalized()
        u=d.orthogonal().normalized()*r
        v=d.cross(u)
        self.loft([[Vector(p)+u*cos(i*2*pi/n)+v*sin(i*2*pi/n) for i in range(n)] for p in (a,b)],[k])

    def hull(self,s):
        rows = []
        for z,w,front,back in [(-.65,.35,5.65,-6.55),(.15,.65,6.58,-6.75),
                               (.58,.72,6.83,-6.75),(.70,.73,6.87,-6.75),(.94,.74,6.92,-6.75)]:
            shape=[(-w,back),(w,back),(w,3.3),(.55*w,5.4),(.06,front),(-.06,front),(-.55*w,5.4),(-w,3.3)]
            rows.append([(s*1.94+x,y,z) for x,y in shape])
        if self.level==2:
            self.loft([rows[0],rows[-1]],['blue'])
        else:
            self.loft(rows,['black','blue','stripe','blue'])

    def house(self):
        # The cabin roof stays well forward of the balloon's flare.
        self.box(0,3.27,1.62,3.84,3.95,1,'white',.24)
        if self.level==2:
            self.box(0,3.27,2.65,3.7,3.9,1.06,'window')
            self.box(0,3.27,3.27,4.2,4.5,.18,'white')
            return
        self.box(0,3.27,2.12,3.91,4,.13,'blue',.26)
        self.box(0,3.27,2.66,3.69,3.86,1.1,'window',.32)
        self.box(0,3.27,3.22,4.24,4.45,.14,'blue',.32)
        self.box(0,3.27,3.32,4.28,4.49,.11,'white',.32)
        for s in (-1,1):
            for y in [1.66,2.65,3.8,4.88]:
                self.box(1.85*s,y,2.68,.09,.095,1.02,'white')
            for x in [0,.78,1.52]:
                self.box(s*x,5.205,2.68,.064,.08,1.03,'white')
            self.box(.96*s,1.33,2.68,.12,.09,1.02,'white')
            self.box(s*1.93,3.28,1.85,.034,3.45,.095,'stripe')
            self.box(s*1.95,3.44,3.423,.24,.32,.096,'blue')
            self.box(s*1.95,3.44,3.516,.195,.27,.092,'green' if s>0 else 'rescue')
            if not self.level:
                self.box(s*1.96,2.54,3.46,.086,1.31,.17,'blue')
                for x in [.4,1.14]:
                    self.pipe((x*s,5.243,2.23),((x+.16)*s,5.243,2.77),.017,'black')
                    self.pipe(((x+.07)*s,5.253,2.42),((x+.24)*s,5.253,3.00),.023,'rubber')
                for y in [2.16,3.22,4.33]:
                    self.box(s*1.85,y,2.98,.017,.88,.06,'reflection')
                self.box(s*1.94,3.25,1.53,.055,2.85,.10,'blue')
                for j in range(6):
                    self.box(s*1.935,4.31+j*.074,1.70,.05,.035,.17,'black')
                for y in [1.7,4.86]:
                    self.pipe((s*1.9,y,1.83),(s*2.04,y,3.17),.024)
                self.pipe((s*1.72,4.3,3.38),(s*1.72,4.15,4.21),.019)
        self.box(0,1.28,2.14,1.14,.1,2.04,'blue')
        self.box(0,1.22,2.14,1.01,.07,1.96,'white')
        self.box(0,1.175,2.52,.82,.035,.95,'window',.012)
        self.box(.39,1.14,1.96,.14,.06,.04,'trim')
        if self.level==0:
            self.box(0,1.06,1.19,1.18,.26,.14,'pad')
            for i in range(3):
                self.box(0,.975+i*.075,1.264,1.03,.014,.008,'trim')
            for x in [-.56,.56]:
                self.pipe((x,1.07,1.53),(x,1.07,2.69),.025)
                for z in (1.53,2.69):
                    self.pipe((x,1.07,z),(x,1.33,z),.025)
            for x in (-1.28,1.28):
                self.box(x,1.276,1.61,.79,.077,.51,'deck',.028)
                self.box(x,1.224,1.61,.70,.05,.42,'white',.018)
                for j in range(5):
                    self.box(x,1.19,1.49+.055*j,.53,.027,.022,'pad')
                self.box(x,1.098,3.2,.44,.16,.2,'rubber')
                self.box(x,1.01,3.2,.36,.02,.12,'white')
            for s in (-1,1):
                self.pipe((.67*s,3.38,4.50),(.67*s,3.38,4.82),.016)
                self.pipe((0,3.38,3.86),(.45*s,3.38,4.5),.021)
                self.box(s*1.1,4.58,3.414,.95,.61,.078,'deck',.07)
                self.box(s*1.1,4.58,3.47,.81,.48,.04,'window',.03)
            self.pipe((0,3.38,4.13),(0,3.38,4.16),.397,'blue',16)
        self.box(0,3.38,3.51,1.05,.95,.29,'deck',.08)
        self.pipe((0,3.38,3.65),(0,3.38,4.86),.055)
        self.pipe((0,3.38,4.04),(0,3.38,4.24),.39,'white',12)
        self.pipe((0,3.38,4.84),(0,3.38,4.96),.084,'white')
        self.pipe((-.74,3.38,4.5),(.74,3.38,4.5),.038)

    def landing(self):
        y=LAND[1]
        self.box(0,y,DECK+.025,3.3,3,.05,'pad',.18)
        if self.level==2:
            return
        for s in (-1,1):
            # Low corner chocks leave the deck clear for crew.
            for t in (-1,1):
                self.box(1.24*s,y+.825*t,DECK+.11,.16,.35,.12,'gold',.04)
                self.box(1.08*s,y+1.075*t,DECK+.11,.48,.15,.12,'gold',.04)
            self.box(1.79*s,y,DECK+.006,.072,3.65,.012,'white')
            self.box(0,y+1.79*s,DECK+.006,3.54,.07,.012,'white')
            if not self.level:
                for j in range(7):
                    self.box(1.95*s,y-1.58+j*.52,DECK+.006,.11,.24,.012,'gold')
                for x in (-1.04,1.04):
                    self.box(x,y+s*1.37,DECK+.058,.68,.057,.016,'white')

    def rail(self,s):
        x=s*2.70
        segments=[(-6.33,-4.3,2),(-.53,5.74,6)]
        for start,end,num in segments:
            if self.level:
                num = 1
            for i in range(num+1):
                y=start+(end-start)*i/num
                self.pipe((x,y,DECK),(x,y,2.1),.029)
            for z in ([2.1] if self.level else [1.54,2.1]):
                self.pipe((x,start,z),(x,end,z),.032)
        if self.level:
            return
        for y in [-5.91,.18,2.25,4.48]:
            self.pipe((x,y,2.1),(s*2.95,y,1.27),.011,'black')
            self.pipe((s*2.95,y,1.3),(s*2.95,y,.54),.134,'white',10)
            for z in [.52,1.28]:
                self.pipe((s*2.95,y,z),(s*2.95,y,z+.075),.12,'blue',8)
        for y in (-6.12,5.44):
            self.box(s*2.43,y,1.16,.15,.34,.08,'trim')
            for offset in (-.08,.08):
                self.pipe((s*2.43,y+offset,1.19),(s*2.43,y+offset,1.25),.033)
            self.pipe((s*2.43,y-.22,1.25),(s*2.43,y+.22,1.25),.04)
        # Life ring secured outside the walkaround rail.
        for i in range(24):
            def at(j):
                return (s*2.77,.96+.351*cos(j*pi/12),1.65+.351*sin(j*pi/12))
            self.pipe(at(i),at(i+1),.066,'white' if i%6<2 else 'rescue',6)
        for i in range(4):
            self.box(s*1.94,-6.76,.26+i*.082,.56,.035,.038,'black')
        self.pipe((s*1.94,-6.72,-.09),(s*1.94,-7.02,-.09),.27,'rubber',10)
        self.pipe((s*1.94,-7.02,-.09),(s*1.94,-7.04,-.09),.211,'black',10)

    def make(self):
        for s in (-1,1):
            self.hull(s)
        self.box(0,-.25,.91,5.68,13.1,.28,'white',.55)
        self.box(0,-.25,1.07,5.62,13.05,.1,'deck',.53)
        self.house()
        self.landing()
        if self.level<2:
            self.box(0,-.25,.92,5.77,13.16,.115,'rubber',.56)
            for s in (-1,1):
                self.rail(s)
            self.pipe((-2.70,5.74,2.1),(2.70,5.74,2.1),.03)
            for x in [-1.84,-.92,0,.92,1.84]:
                self.pipe((x,5.74,DECK),(x,5.74,2.1),.023)
            if self.level==0:
                for s in (-1,1):
                    self.box(s*1.95,-5.48,1.34,1.04,1.11,.44,'white',.09)
                    self.box(s*1.95,-5.48,1.54,1.065,1.135,.041,'rubber',.08)
                    self.box(s*1.95,-6.04,1.38,.19,.04,.047,'trim')
                    self.box(s*1.95,-5.48,1.59,1.08,1.15,.09,'oak',.09)
                    for j in range(6):
                        self.box(s*1.95,-5.93+j*.18,1.638,.98,.012,.01,'blue')
                    for y in [-6.53,-4.62,-.34]:
                        self.box(s*1.4,y,1.13,.32,.13,.02,'trim')
                for j in range(7):
                    self.box(0,-6.38+j*.16,1.125,2.2,.016,.01,'pad')
        return self


def build(level,name):
    boat = Boat(level).make()
    m=bpy.data.meshes.new(name)
    m.from_pydata(boat.v,[],boat.f)
    assert not m.validate()
    for mat in mats:
        m.materials.append(mat)
    for face,k in zip(m.polygons,boat.k,strict=True):
        face.material_index=k
    m.update()
    assert all(f.area>1e-9 for f in m.polygons)
    ob=bpy.data.objects.new(name,m)
    scene.collection.objects.link(ob)
    ob['basketOriginYUp']=[LAND[0], LAND[2], -LAND[1]]
    tris=sum(len(f.vertices)-2 for f in m.polygons)
    print('RECOVERY',name,tris,flush=True)
    assert tris <= [12000,3000,250][level]
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    copy=m.copy()
    ob.data=copy
    attr=copy.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='CORNER')
    for f in copy.polygons:
        for i in f.loop_indices:
            attr.data[i].color=mats[f.material_index].diffuse_color
    copy.materials.clear()
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),use_selection=True,export_format='GLB',
                              export_extras=True,export_yup=True,export_materials='NONE',
                              export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True)
    ob.data=m
    bpy.data.meshes.remove(copy)
    ob.hide_render = ob.hide_viewport = bool(level)
    return ob


boats=[build(i,'tender-'+k) for i,k in enumerate(('near','mid','far'))]


def aim(ob,xyz):
    ob.rotation_euler=(Vector(xyz)-ob.location).to_track_quat('-Z','Y').to_euler()


scene.world=bpy.data.worlds.new('Lake morning')
scene.world.use_nodes=True
sky=scene.world.node_tree.nodes.get('Background')
sky.inputs[0].default_value=(.54,.72,1,1)
sky.inputs[1].default_value=.66
light=bpy.data.lights.new('Daybreak',type='SUN')
light.energy=5.2
light.color=(1,.81,.59)
light.angle=.08
sun=bpy.data.objects.new('Daybreak',light)
scene.collection.objects.link(sun)
sun.location=(11,-8,12)
aim(sun,(0,0,0))
cam=bpy.data.objects.new('Review',bpy.data.cameras.new('Review'))
scene.collection.objects.link(cam)
scene.camera=cam
cam.location=(17,-14,9)
cam.data.lens=46
aim(cam,(0,0,1.3))
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=5
scene.cycles.use_denoising=True
scene.render.resolution_percentage=100
scene.render.resolution_x,scene.render.resolution_y=1280,800
scene.view_settings.look='AgX - Medium High Contrast'
scene.render.filepath='//tender.png'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.object.select_all(action='DESELECT')
boats[0].select_set(True)
bpy.context.view_layer.objects.active=boats[0]
bpy.ops.wm.save_as_mainfile(filepath=str(out/'tender.blend'),compress=True)


def render(name):
    scene.render.filepath=str(out/(name+'.png'))
    bpy.ops.render.render(write_still=True)


if '--review' in sys.argv:
    bpy.ops.mesh.primitive_plane_add(size=500)
    water=bpy.data.materials.new('Waterline study')
    water.use_nodes=True
    tree=water.node_tree
    bs=tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(.008,.083,.15,1)
    bs.inputs['Roughness'].default_value=.24
    tex=tree.nodes.new('ShaderNodeTexCoord')
    wave=tree.nodes.new('ShaderNodeTexNoise')
    wave.inputs['Scale'].default_value=1.8
    bump=tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.48
    bump.inputs['Distance'].default_value=.064
    tree.links.new(tex.outputs['Object'],wave.inputs['Vector'])
    tree.links.new(wave.outputs['Fac'],bump.inputs['Height'])
    tree.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    bpy.context.object.data.materials.append(water)
    with bpy.data.libraries.load(str(Path('renders/balloon/sierra.blend').resolve())) as (src,dst):
        dst.objects=['near','Gondola.near','Envelope.near']
    for ob in dst.objects:
        scene.collection.objects.link(ob)
    dst.objects[0].location=LAND
    bpy.context.view_layer.update()
    bottom=min((dst.objects[1].matrix_world @ v.co).z for v in dst.objects[1].data.vertices)
    assert abs(bottom-LAND[2]) < .001
    # Test the inflated assembly in the contact pose with the actual hull mesh.
    from mathutils.bvhtree import BVHTree
    def tree_of(ob):
        return BVHTree.FromPolygons([ob.matrix_world @ v.co for v in ob.data.vertices],
                                    [list(p.vertices) for p in ob.data.polygons])
    hull=tree_of(boats[0])
    for piece in dst.objects[1:]:
        hits=hull.overlap(tree_of(piece))
        assert all(max(boats[0].data.vertices[i].co.z for i in boats[0].data.polygons[f].vertices)
                   <=LAND[2]+.001 for f,_ in hits), piece.name
    dst.objects[0].location.z+=.01
    bpy.context.view_layer.update()
    assert not hull.overlap(tree_of(dst.objects[1]))
    dst.objects[0].location.z=LAND[2]
    render('landing')
    dst.objects[0].location.z+=9
    render('tender')
