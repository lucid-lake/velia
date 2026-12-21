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
DECK = 3.80
LAND = (0,-2.2,DECK+.05)
palette = dict(blue='12344C', white='F1ECDA', deck='6DCBB7', black='191B22', window='163B4E',
               stripe='247F76', rescue='EB592E', trim='B3C5C8', gold='EDA840', green='36B69D',
               rubber='323339', net='292F34', line='C2C6B2', pad='509B86', oak='BA8050', reflection='39667A')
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
        for z,w,bow in [(-.92,.48,16.1),(.14,.72,17.5),(.71,.81,18.29),(.93,.82,18.29)]:
            shape=[(-w,-18.28),(w,-18.28),(w,14.0),(.68*w,16),(.035,bow),(-.035,bow),(-.68*w,16),(-w,14.0)]
            rows.append([(s*2.48+x,y,z) for x,y in shape])
        if self.level==2:
            self.loft([rows[0],rows[-1]],['white'])
        else:
            self.loft(rows,['pad','white','white'])

    def safety_net(self,side,y):
        # Two families of narrow webbing strips on the inclined catching
        # net. Actual open cells let the lake, sky and rigging show through.
        def point(t,v):
            return (side*(3.19+2.87*v),y+4*t,3.79+2.24*v)
        for slope in (-1,1):
            for k in range(1,32):
                u=k/16
                a=max(0,u-1)
                b=min(1,u)
                def strand(t):
                    return point(t,u-t if slope==1 else 1-u+t)
                l,r=strand(a),strand(b)
                j=len(self.v)
                self.v.extend([(x,q+sg*.013,z) for (x,q,z),sg in ((l,-1),(l,1),(r,1),(r,-1))])
                self.face((j,j+1,j+2,j+3),'net')
        self.pipe(point(0,1),point(1,1),.036,'stripe',4)

    def equipment(self):
        # Non-slip tracks, a bundled fender in a harness, and a compact
        # line drum. Leave both the basket pad and the crew lanes clear.
        B=self.box
        for side in (-1,1):
            for x in (.44,1.41,2.31):
                for y,l in ((7.9,14.7),(-10.64,11.9)):
                    B(side*x,y,3.81,.113,l,.021,'stripe')
            for y in (-16.9,-15.4,-13.9,11.5,12.9,14.3):
                B(side*3.19,y,4.33,.055,.055,1.08,'green')
            for y in (-15.58,12.9):
                for z in (4.35,4.85):
                    B(side*3.19,y,z,.054,3.12,.054,'green')
        x,y=-2.12,8.5
        rings=[]
        for z,r in ((3.83,.44),(4.04,.63),(4.34,.58),(4.55,.39),(4.61,.14)):
            rings.append([(x+r*cos(i*pi/8),y+r*sin(i*pi/8),z) for i in range(16)])
        self.loft(rings,['black','rubber','rubber','black'])
        for i in range(8):
            a=i*pi/4
            self.pipe((x+.65*cos(a),y+.65*sin(a),4.12),(x+.14*cos(a),y+.14*sin(a),4.64),.033,'black',4)
        for z,r in [(4.12,.65),(4.41,.53)]:
            for i in range(12):
                def knot(k):
                    return x+r*cos(k*pi/6),y+r*sin(k*pi/6),z
                self.pipe(knot(i),knot(i+1),.038,'black',3)
        B(2.59,7.54,3.94,.81,.9,.27,'stripe',.06)
        for x in (2.28,2.90):
            B(x,7.54,4.22,.09,.49,.56,'black')
        for x,r,w,k in ((2.59,.23,.59,'line'),(2.36,.34,.055,'black'),(2.82,.34,.055,'black'),(2.95,.105,.21,'trim')):
            self.pipe((x-w/2,7.54,4.44),(x+w/2,7.54,4.44),r,k,12)
        for x in (2.42,2.49,2.56,2.63,2.70,2.77):
            self.pipe((x-.022,7.54,4.44),(x+.022,7.54,4.44),.246,'trim',9)
        for side in (-1,1):
            self.pipe((side*3.11,10.08,3.84),(side*3.11,10.08,4.79),.032,'trim',5)
            self.pipe((side*3.11,10.08,4.79),(side*3.16,12.04,4.86),.042,'green',5)
        # Life ring facing the launch, clipped to the port rail.
        for i in range(16):
            def ring(j):
                return (-3.12,12.7+.353*cos(j*pi/8),4.37+.353*sin(j*pi/8))
            self.pipe(ring(i),ring(i+1),.078,'rescue' if i%4 else 'line',5)

    def make(self):
        # Open two-storey launch catamaran. Only the after corners have
        # standing rails on top. The recovery path stays unobstructed.
        near=self.level==0
        far=self.level==2
        B=self.box
        def rod(a,b,r,c='green'):
            self.pipe(a,b,r,c,4)
        B(0,-.5,.99,6.61,35.5,.19,'white')
        B(0,-.5,3.61,6.70,35.5,.26,'green')
        B(0,-.5,3.77,6.64,35.44,.06,'deck')
        B(0,13,2.27,5.54,5.4,2.38,'white',0 if far else .35)
        B(0,13,2.72,5.61,5.47,1.12,'window',0 if far else .36)
        if not far:
            B(0,-.5,1.09,6.73,35.55,.12,'rubber')
            B(0,-.5,3.68,6.77,35.53,.07,'white')
            B(0,-2.2,3.825,4.75,4.16,.05,'pad',.19)
            B(0,5,2.27,2.3,5,2.38,'stripe')
            B(0,5,2.82,2.36,5.05,.94,'window')
            for y in (-14.5,-8,.8,8.3):
                B(0,y,3.43,6.42,.09,.13,'green')
            for x in (-2.05,-.7,.7,2.05):
                B(x,15.737,2.73,.083,.05,1.14,'white')
        for s in (-1,1):
            self.hull(s)
            x=s*3.16
            for y in ([-16,-3,9] if far else range(-17,17,3)):
                B(x,y,2.28,.145,.15,2.39,'green')
                if not far:
                    rod((x,y,2.89),(x,y+.8,3.5),.062)
                    if near:
                        rod((x,y,2.89),(x,y-.8,3.5),.062)
                        B(x,y,1.34,.18,.2,.39,'stripe')
            if far:
                continue
            # Outboard guide stanchions, lifting tackle and high visibility tips.
            for y in [-15,-11,-7,-3,1,5,9,13]:
                tip=(s*7.25,y,7.0)
                rod((x,y,3.78),tip,.045,'trim')
                if near:
                    if y < 13:
                        self.safety_net(s,y)
                    rod((x,y,3.78),(s*6.06,y,6.03),.067,'green')
                    self.pipe((s*7.2,y-.054,6.99),(s*7.2,y+.054,6.99),.105,'rubber',7)
                    rod((s*7.23,y,7.02),(s*6.04,y,6.02),.013,'line')
                    B(x,y,3.8,.16,.36,.12,'rubber')
            for z in (1.58,2.06):
                B(s*3.23,-.9,z,.058,34,.058,'green')
            B(s*2.42,-6.7,1.45,.6,19,.61,'stripe')
            B(s*2.42,-6.7,1.79,.65,19,.085,'oak')
            for y in [-11.9,10.8]:
                B(s*2.61,y,4.04,1.09,1.83,.48,'green',.09)
                B(s*2.61,y,4.32,1.12,1.88,.08,'white')
            for y in [-17.9,14]:
                for z in [4.36,4.85]:
                    B(s*1.68,y,z,3.33,.052,.052,'green')
                for a in [1.42,3.2]:
                    B(s*a,y,4.33,.058,.058,1.09,'green')
            if near:
                for y in [-16,-10,-4,2,8,14]:
                    rod((s*3.39,y,1.96),(s*3.39,y,1.4),.024,'trim')
                    tilt=.08*sin(23*y+s)
                    rod((s*3.45,y,1.35),(s*3.45,y+tilt,.61),.145,'white')
                    rod((s*3.45,y+tilt,.63),(s*3.45,y+tilt,.52),.093,'blue')
                    rod((s*3.45,y,1.45),(s*3.45,y,1.32),.11,'blue')
                for y in [10.8,12.2,13.6,15.2]:
                    B(s*2.8,y,2.72,.07,.069,1.16,'white')
                # Life rings with four reflective lashings.
                for j in range(16):
                    def pt(i):
                        return (s*3.32,6.3+.34*cos(i*pi/8),2.34+.34*sin(i*pi/8))
                    rod(pt(j),pt(j+1),.076,'rescue' if j%4 else 'white')
                for y in range(-16,14,2):
                    B(s*3.25,y,1.59,.042,.043,.98,'green')
                for y in [-3.9,-.5]:
                    B(s*1.8,y,3.854,.42,.035,.008,'white')
        if near:
            self.equipment()
            # Crossmembers, deck drainage, fairleads and valances under
            # the open passenger deck. Each bulkhead has a different fit.
            for s in (-1,1):
                B(s*3.34,-.5,3.59,.069,35.51,.081,'stripe')
                B(s*3.32,-.6,1.274,.047,34.18,.159,'white')
                B(s*3.256,-.5,3.811,.086,35.38,.039,'trim')
                B(s*2.08,11.82,3.837,.084,7.73,.029,'white')
                for y in (-16.9,-10.7,-4.9,1.1,7.2,13.2):
                    B(s*3.34,y,1.284,.04,.47,.062,'rubber')
                    B(s*3.354,y,3.51,.045,.17,.23,'trim')
                for y in (-13.6,-10.6,-7.6,-4.6,-1.6,1.4):
                    B(s*2.74,y,2.05,.093,2.35,.47,'oak',.04)
                    B(s*2.76,y,2.31,.11,2.37,.081,'white')
                for x in (1.11,2.11,3.11):
                    rod((s*x,-17.8,1.26),(s*x,-17.8,3.51),.045,'green')
                for y in (-17.46,-11.67,10.85):
                    B(s*2.61,y,4.352,.34,.27,.07,'trim')
                    B(s*2.61,y,4.398,.25,.18,.047,'rubber')
                # Paired cable bollards and the orange foam of a stowed
                # rescue board in its under-deck rack.
                rod((s*2.86,-16.1,3.81),(s*2.86,-16.1,4.08),.091,'trim')
                rod((s*2.86,-16.39,4.07),(s*2.86,-15.81,4.07),.047,'trim')
                B(s*2.97,-14.5,2.87,.16,3.59,.37,'rescue',.075)
                for y in (-15.57,-13.51):
                    B(s*2.97,y,2.88,.19,.11,.42,'rubber')
            # Transom supports and diagonal bracing across the open well.
            for side in (-1,1):
                rod((side*2.84,-17.81,3.51),(side*.78,-17.81,1.16),.079,'green')
                rod((side*3.01,-17.86,1.04),(side*1.81,-17.86,.38),.061,'stripe')
                B(side*2.45,-18.29,.75,1.55,.07,.115,'white')
            # A deflector below the bridge instead of a sheer vertical wall.
            for z,y,w in ((1.34,15.82,4.62),(2.03,15.805,4.83),(3.27,15.8,4.96)):
                B(0,y,z,w,.12,.08,'trim')
            for s in (-1,1):
                B(s*2.357,15.76,1.59,.068,.21,.85,'stripe')
                rod((s*1.82,14.95,.92),(s*.51,16.46,.38),.09,'green')
            for y in (-15,-7,1,9,15):
                B(0,y,.785,5.23,.19,.26,'stripe')
            # Bridge brow, wiper arms, two stainless grab rails and a pair
            # of forward mooring bitts, all below the landing surface.
            B(0,15.83,3.355,5.78,.61,.088,'green',.12)
            B(0,15.79,2.137,5.0,.17,.07,'stripe')
            for i in [-1.37,0,1.37]:
                rod((i-.16,15.82,3.27),(i+.18,15.82,2.56),.018,'rubber')
                rod((i+.18,15.82,2.29),(i+.18,15.82,2.94),.021,'rubber')
            for s in (-1,1):
                for j in range(3):
                    B(s*(.5+j*.21),15.74,1.62,.12,.04,.27,'pad')
                B(s*2.78,15.44,3.11,.15,.26,.23,'rescue' if s<0 else 'green')
                rod((s*2.72,16.68,1.09),(s*2.72,16.68,1.42),.088,'rubber')
                rod((s*2.72,16.43,1.37),(s*2.72,16.93,1.37),.048,'trim')
                for z in (1.57,1.97):
                    rod((0,16.99,z),(s*3.21,16.99,z),.028,'green')
                for x in (.48,1.87,3.21):
                    rod((s*x,16.99,1.08),(s*x,16.99,2.0),.024,'green')
                for k in range(4):
                    B(s*3.23,13.96,2.32+.097*k,.05,.38,.032,'trim')
                # Accessible safety equipment at the two waiting positions.
                B(s*2.33,-9.65,4.08,.71,.83,.56,'stripe',.048)
                B(s*2.33,-9.65,4.41,.78,.89,.11,'oak',.048)
                for offset in [-.18,.18]:
                    rod((s*2.33+offset,-9.65,4.46),(s*2.33+offset,-9.65,4.81),.115,'rescue')
                    rod((s*2.33+offset,-9.65,4.81),(s*2.33+offset,-9.65,4.89),.068,'rubber')
                # Cable stays supporting the outboard guides.
                for y in [-15,-11,-7,-3,1,5,9,13]:
                    rod((s*3.24,y+1.65,3.72),(s*6.95,y,6.79),.012,'trim')
                    rod((s*3.24,y-1.65,3.72),(s*6.95,y,6.79),.012,'trim')
            for y in [-17.94,14]:
                for x in [-2.5,-.55,.55,2.5]:
                    B(x,y,4.31,.034,.042,1.05,'green')
            for x in (-2.1,2.1):
                B(x,12.13,4.09,.62,.61,.58,'stripe',.04)
            for j in range(8):
                rod((-.62,-17.93,1.23+.31*j),(.62,-17.93,1.23+.31*j),.028,'trim')
            for s in (-1,1):
                rod((s*.58,-17.93,1.1),(s*.58,-17.93,3.78),.042,'trim')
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
