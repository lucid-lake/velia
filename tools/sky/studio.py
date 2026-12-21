"""Private review scenes and neutral, colour-baked GLBs for Busy Sky."""
import bpy, json, math, sys
from mathutils import Vector
from pathlib import Path
from math import cos,sin,pi

out=Path('renders/sky').resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=6
scene.cycles.use_denoising=True
scene.render.resolution_percentage=100
scene.view_settings.look='AgX - Medium High Contrast'
bpy.context.preferences.filepaths.save_version=0
scene.world=bpy.data.worlds.new('Haze')
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.52,.71,.98,1)
bg.inputs[1].default_value=.64


def aim(ob,xyz):
    ob.rotation_euler=(Vector(xyz)-ob.location).to_track_quat('-Z','Y').to_euler()


def link(name,data):
    ob=bpy.data.objects.new(name,data)
    scene.collection.objects.link(ob)
    return ob


sun=link('Morning',bpy.data.lights.new('Morning','SUN'))
sun.data.energy=4.5
sun.data.angle=.08
sun.data.color=(1,.81,.61)
sun.location=(12,-9,8)
aim(sun,(0,0,0))
cam=link('Review',bpy.data.cameras.new('Review'))
scene.camera=cam
scene.render.filepath='//review.png'


def shot(name,eye,target,lens=55,w=1152,h=768):
    cam.location=eye
    cam.data.lens=lens
    aim(cam,target)
    scene.render.resolution_x,scene.render.resolution_y=w,h
    if '--review' in sys.argv:
        scene.render.filepath=str(out/(name+'.png'))
        bpy.ops.render.render(write_still=True)


def rgba(c):
    return tuple(((x/255+.055)/1.055)**2.4 for x in bytes.fromhex(c))+(1,)


def paint(c,rough=.58,metal=0):
    if c in bpy.data.materials:
        return bpy.data.materials[c]
    m=bpy.data.materials.new(c)
    m.use_nodes=True
    m.diffuse_color=rgba(c)
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=m.diffuse_color
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    return m


def pipe(name,path,r,c,parent=None,n=6):
    vs,fs=[],[]
    for j,p in enumerate(path):
        d=(Vector(path[min(len(path)-1,j+1)])-Vector(path[max(0,j-1)])).normalized()
        u=d.orthogonal().normalized() if not j else (u-d*u.dot(d)).normalized()
        v=d.cross(u)
        for i in range(n):
            a=2*pi*i/n
            vs.append(Vector(p)+r*(cos(a)*u+sin(a)*v))
            k=j*n+i
            l=j*n+(i+1)%n
            if j: fs.append((k-n,l-n,l,k))
    fs.extend([list(reversed(range(n))),list(range(len(vs)-n,len(vs)))])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vs,[],fs)
    mesh.materials.append(paint(c))
    ob=link(name,mesh)
    ob.parent=parent
    for f in mesh.polygons:
        f.use_smooth=len(f.vertices)==4
    return ob


def load(file,names):
    with bpy.data.libraries.load(str(Path(file).resolve())) as (src,dst):
        dst.objects=names
    for obj in dst.objects:
        scene.collection.objects.link(obj)
    return dst.objects


def save(name):
    scene.render.filepath='//'+name+'.png'
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(name+'.blend')),compress=True)


def game_mesh(objs,name,limit):
    # Join sub-parts without changing the editable master. All colour data
    # travels with the vertices. Separate files keep the crew removable.
    v,f,flat,cols=[],[],[],[]
    bpy.context.view_layer.update()
    for ob in objs:
        m=ob.data
        first=len(v)
        v.extend(ob.matrix_world @ p.co for p in m.vertices)
        for face in m.polygons:
            f.append([first+i for i in face.vertices])
            flat.append(face.use_smooth)
            if m.color_attributes.get('Kit'):
                cols.extend(m.color_attributes['Kit'].data[i].color[:] for i in face.vertices)
            else:
                cols.extend([m.materials[face.material_index].diffuse_color[:]]*len(face.vertices))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(v,[],f)
    for face,smooth in zip(mesh.polygons,flat): face.use_smooth=smooth
    color=mesh.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='CORNER')
    for q,c in zip(color.data,cols,strict=True): q.color=c
    tri=sum(len(row)-2 for row in f)
    print('CHECK',name,tri,'/',limit,flush=True)
    assert tri<=limit
    obj=link(name,mesh)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),use_selection=True,export_format='GLB',
        export_materials='NONE',export_yup=True,export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True)
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.meshes.remove(mesh)


def people():
    group=[]
    m=paint('FEFEFD')
    tree=m.node_tree
    a=tree.nodes.new('ShaderNodeVertexColor')
    a.layer_name='Kit'
    tree.links.new(a.outputs['Color'],tree.nodes.get('Principled BSDF').inputs['Base Color'])
    for d in json.loads((out/'people.json').read_text()):
        print('POSE',d['name'],flush=True)
        mesh=bpy.data.meshes.new(d['name'])
        mesh.from_pydata(d['vertices'],[],d['faces'])
        mesh.materials.append(m)
        attr=mesh.color_attributes.new(name='Kit',type='BYTE_COLOR',domain='POINT')
        attr.data.foreach_set('color',[x for c in d['colors'] for x in rgba(c)])
        mesh.polygons.foreach_set("use_smooth",[True]*len(mesh.polygons))
        mesh.validate()
        mesh.update()
        o=link(d['name'],mesh)
        o.location=d['base']
        bpy.context.view_layer.objects.active=o
        foot=o.location.z
        portrait=o.copy()
        portrait.data=o.data.copy()
        scene.collection.objects.link(portrait)
        portrait.name=o.name+' portrait'
        portrait.hide_render=True
        portrait.hide_viewport=True
        mod=o.modifiers.new('Distance','DECIMATE')
        cap=o.vertex_groups.new(name='Brim')
        cap.add(list(range(len(mesh.vertices))),1.,'REPLACE')
        cap.add([i for i,c in enumerate(d['classes']) if c==15],.18,'REPLACE')
        mod.vertex_group=cap.name
        mod.vertex_group_factor=2.0
        mod.ratio=(990 if len(group)<3 else 985)/len(mesh.polygons)
        print("Reducing", o.name,flush=True)
        bpy.ops.object.modifier_apply(modifier=mod.name)
        o.location.z=foot-min(v.co.z for v in o.data.vertices)
        group.append(o)
    return group


def deck():
    root,basket,envelope=load('renders/balloon/sierra.blend',['near','Gondola.near','Envelope.near'])
    boat,=load('renders/recovery/tender.blend',['tender-near'])
    actors=people()
    game_mesh(actors[:3],'passengers',3300)
    game_mesh(actors[3:],'deckhands',4200)
    for i,ob in enumerate(actors):
        portrait=bpy.data.objects[ob.name+' portrait']
        portrait.hide_render=portrait.hide_viewport=False
        ob.hide_render=ob.hide_viewport=True
        if i<3:
            ob.parent=root
            portrait.parent=root
    # Fuel feed and control handles remain attached to the basket.
    for s in (-1,1):
        pipe('Control',[(s*.25,0,2.3),(s*.25,0,2.15),(s*.13,0,2.15)],.019,'B62A1E',root)
        pipe('Hose',[(s*.74,.46,.41),(s*.81,.54,1.1),(s*.57,.39,2.36),(s*.25,0,2.3)],.018,'242731',root)
        pipe('Cylinder',[(s*.66,.32,.13),(s*.66,.32,.88)],.145,'939E9C',root,10)
        pipe('Valve',[(s*.66,.32,.87),(s*.66,.32,.96)],.043,'DF873A',root)
    # Extended handle under the pilot's left burner.
    pipe('Control grip',[(-.13,0,2.15),(-.067,.32,2.06)],.023,'A62721',root,n=4)
    # Coiled lines on aft lockers. Wind the coil inward on the lid.
    lines=[]
    for s in (-1,1):
        line=[]
        for i in range(28):
            a=i*pi/5
            r=.33-.0068*i
            line.append((s*2.61+r*cos(a),-11.9+r*sin(a),4.383))
        lines.append(pipe('Recovery line',line,.023,'DED0A3',n=4))
    game_mesh([basket,envelope]+[o for o in root.children if o.name.startswith(('Control','Hose','Cylinder','Valve'))],
              'sierra',14700)
    game_mesh([boat,*lines],'tender',11400)
    # Shape controls for the final inflation and the gathered fabric before pack-up.
    # The skirt stays on its cables. The folded bag is a separate stowed asset.
    envelope.shape_key_add(name='Upright',from_mix=False)
    for label,collapse in [('Filling',.36),('Gathered',.90)]:
        key=envelope.shape_key_add(name=label,from_mix=False)
        key.value=0.0
        for i,v in enumerate(envelope.data.vertices):
            x,y,z=v.co
            t=max(0,(z-3.55)/23.03)
            a=math.atan2(y,x)
            k=1-collapse*min(1,t*6)*(.92+.06*cos(8*a))
            key.data[i].co=(x*k,y*k-6*t*collapse,3.55+(z-3.55)*(1-collapse*.78)+.26*t*collapse*sin(6*a))
    for label,value,expected in [('Gathered',1.,10.4),('Filling',1.,20.1),('Filling',0.,26.58)]:
        key=envelope.data.shape_keys.key_blocks[label]
        key.value=value
        bpy.context.view_layer.update()
        ev=envelope.evaluated_get(bpy.context.evaluated_depsgraph_get())
        height=max(p.co.z for p in ev.data.vertices)
        print('SHAPE',label,value,height,flush=True)
        assert abs(height-expected)<.4
        key.value=0.
    # Bag stands alone at the basket station on cancelled mornings.
    bag=[]
    path=[(x*.22,0,.38+.024*sin(x*3)) for x in range(-5,6)]
    bag.append(pipe('Packed envelope',path,.36,'1D344A',n=16))
    for x in (-.72,-.28,.28,.72):
        band=[(x,.371*cos(i*pi/10),.38+.371*sin(i*pi/10)) for i in range(21)]
        bag.append(pipe('Compression webbing',band,.025,'DC5E36',n=5))
        bag.append(pipe('Grip',[(x,-.12,.75),(x,-.078,.81),(x,.078,.81),(x,.12,.75)],.018,'292E34'))
    game_mesh(bag,'stowed',1800)
    for o in bag:
        o.location=(0,-2.2,3.85)
        o.hide_render=o.hide_viewport=True
    root.location=(0,-2.2,3.85)
    # Burner intensity is a custom property in the Blender master.
    root['burn']=1.
    for i in (-.25,.25):
        l=link('Burner',bpy.data.lights.new('Pulse','POINT'))
        l.parent=root
        l.location=(i,0,3.49)
        l.data.color=(1,.285,.032)
        l.data.shadow_soft_size=.29
        drv=l.data.driver_add('energy').driver
        var=drv.variables.new()
        var.name='burn'
        var.targets[0].id=root
        var.targets[0].data_path='["burn"]'
        drv.expression='burn*410'
    # Tensioned fabric gets light through both sides.
    for m in envelope.data.materials:
        tree=m.node_tree
        trans=tree.nodes.new('ShaderNodeBsdfTranslucent')
        trans.inputs[0].default_value=m.diffuse_color
        mix=tree.nodes.new('ShaderNodeMixShader')
        mix.inputs[0].default_value=.21
        tree.links.new(tree.nodes.get('Principled BSDF').outputs[0],mix.inputs[1])
        tree.links.new(trans.outputs[0],mix.inputs[2])
        tree.links.new(mix.outputs[0],tree.nodes.get('Material Output').inputs['Surface'])
    bpy.ops.mesh.primitive_plane_add(size=800)
    water=bpy.context.object
    water.name='Review water'
    sea=paint('104769',.18)
    water.data.materials.append(sea)
    tree=sea.node_tree
    noise=tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value=2
    bump=tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.3
    bump.inputs['Distance'].default_value=.055
    tree.links.new(tree.nodes.new('ShaderNodeTexCoord').outputs['Object'],noise.inputs['Vector'])
    tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
    tree.links.new(bump.outputs['Normal'],tree.nodes.get('Principled BSDF').inputs['Normal'])
    shot('departure',(12,-18,6.1),(0,-.6,2.65),47)
    save('departure')
    shot('handling',(2.9,-9.2,4.4),(0,-2.2,2.47),51)
    for actor in actors:
        bpy.data.objects[actor.name+' portrait'].hide_render=True
        actor.hide_render=False
    shot('gamecrew',(5,-11,4.6),(0,-2.2,2.47),51)
    shot('aloft',(19,-48,11),(0,-1,14),54,850,1152)


if '--deck' in sys.argv:
    deck()


def glazing(m):
    # Evaluate a review version of the engine glass mask in local coordinates.
    # World axes are the aircraft's axes at the unrotated studio origin.
    t=m.node_tree
    def node(key): return t.nodes.new('ShaderNode'+key)
    def setval(socket,v):
        if isinstance(v,(float,int,tuple)): socket.default_value=v
        else: t.links.new(v,socket)
    def op(k,a,b=0):
        n=node('Math')
        n.operation=k
        for i,p in enumerate((a,b)): setval(n.inputs[i],p)
        return n.outputs[0]
    def mul(a,b): return op('MULTIPLY',a,b)
    def add(a,b): return op('ADD',a,b)
    def sub(a,b): return op('SUBTRACT',a,b)
    def ab(a): return op('ABSOLUTE',a)
    def gt(a,b): return op('GREATER_THAN',a,b)
    def lt(a,b): return op('LESS_THAN',a,b)
    def band(a,b,c): return mul(gt(a,b),lt(a,c))
    def mix(v,a,b):
        n=node('MixShader')
        for i,z in enumerate((v,a,b)): setval(n.inputs[i],z)
        return n.outputs[0]
    def coat(code,rough=.3):
        n=node('BsdfPrincipled')
        n.inputs['Base Color'].default_value=rgba(code)
        n.inputs['Roughness'].default_value=rough
        return n.outputs[0]
    n=node('SeparateXYZ')
    t.links.new(node('NewGeometry').outputs['Position'],n.inputs[0])
    x,f,h=n.outputs[0],n.outputs[1],n.outputs[2]
    ax=ab(x)
    post=add(.98,mul(.45,op('MAXIMUM',0,sub(h,1.55))))
    screen=mul(gt(f,post),mul(gt(ax,.019),gt(h,1.125)))
    chin=mul(gt(ax,.125),mul(gt(f,1.65),band(h,.839,1.034)))
    side=mul(gt(ax,.37),mul(band(h,1.01,2.055),add(band(f,.07,sub(post,.075)),band(f,-.815,-.045))))
    mask=op('MAXIMUM',side,op('MAXIMUM',chin,screen))
    stripe=add(.86,mul(.067,sub(1.55,f)))
    hull=mix(lt(h,stripe),coat('F3F0E6'),coat('113552'))
    hull=mix(lt(ab(sub(h,add(.038,stripe))),.018),hull,coat('B02828'))
    pane=node('BsdfTransparent')
    pane.inputs[0].default_value=(.70,.78,.83,1)
    fres=node('Fresnel')
    fres.inputs['IOR'].default_value=1.43
    glass=mix(add(.045,mul(.79,fres.outputs[0])),pane.outputs[0],coat('5886A4',.15))
    edge=mul(gt(ax,.35),mul(band(h,.674,2.08),
             add(lt(ab(f),.005),add(lt(ab(add(f,.92)),.006),lt(ab(sub(f,post)),.005)))))
    hull=mix(edge,hull,coat('253342'))
    t.links.new(mix(mask,hull,glass),t.nodes.get('Material Output').inputs[0])


def heli():
    bpy.ops.import_scene.gltf(filepath=str(out/'r44.glb'))
    colors=dict(dark='282D32',seat='B1A593',body='E8E8DE',metal='303941',head='616567',lamp='FFF8C9',
                red='B62B32',skin='AE6C46',interior='263344',shirt='20394F',jacket='B63024',
                pants='2B3039',headset='141C25',hull='F5F2E8')
    for ob in list(scene.objects):
        if ob.type!='MESH': continue
        ob.hide_render=ob.hide_viewport=(not ob.name.endswith('.near') or
                  ob.name.split('.')[0] in ('windows','main_rotor','tail_rotor'))
        if ob.hide_render: continue
        key=ob.data.materials[0].name
        c=colors[key]
        if ob.name.startswith('lamp_beacon'): c='D13B22'
        if ob.name.startswith('lamp_port'): c='CC241A'
        if ob.name.startswith('lamp_starboard'): c='189555'
        ob.data.materials[0]=paint(c,.72 if key in ('shirt','skin','jacket','seat') else .28,.5 if key in ['metal','head'] else 0)
        if key=='hull': glazing(ob.data.materials[0])
    # Stationary blade geometry for inspection. The exported game mesh retains
    # the original parametric discs and per-pixel shutter treatment.
    for s in (-1,1):
        for start,end,col in [(.55,4.74,'282C2D'),(4.74,5.03,'E6A042')]:
            a=21*pi/180
            vs=[(s*r*sin(a)+u*cos(a),s*r*cos(a)-u*sin(a),3.12+.012*r)
                for r,u in ((start,-.127),(end,-.127),(end,.127),(start,.127))]
            me=bpy.data.meshes.new('Inspection blade')
            me.from_pydata(vs,[],[(0,1,2,3)])
            me.materials.append(paint(col))
            blade=link('Inspection blade',me)
            blade.modifiers.new('Skin','SOLIDIFY').thickness=.021
        for start,end,col in [(.04,.48,'202431'),(.48,.56,'F5F2EA'),(.56,.67,'202431'),(.67,.735,'F5F2EA')]:
            pipe('Tail blade',[(-.2,-5.895+s*.45*r,1.98+s*.893*r) for r in (start,end)],.047,col,n=4)
    # Turn the studio light toward the passenger side.
    sun.location=(-10,8,13)
    aim(sun,(0,0,0))
    shot('tour',(-12,7,4.5),(0,-.13,1.61),39,1280,740)
    save('tour')
    shot('windshield',(-4,6,2.06),(0,.45,1.54),64)
    shot('profile',(-18,-1.55,1.60),(0,-1.55,1.6),54,1280,600)


if '--heli' in sys.argv:
    heli()


def wing_paint(name,main,trim,start,width,double):
    # A continuous mask keeps the cut straight across triangular canopy cells.
    m=paint('F9F8EE').copy()
    m.name=name
    tree=m.node_tree
    coord=tree.nodes.new('ShaderNodeTexCoord')
    sep=tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(coord.outputs['Object'],sep.inputs[0])
    ab=tree.nodes.new('ShaderNodeMath')
    ab.operation='ABSOLUTE'
    tree.links.new(sep.outputs[0],ab.inputs[0])
    ramp=tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation='CONSTANT'
    scale=tree.nodes.new('ShaderNodeMath')
    scale.operation='DIVIDE'
    scale.inputs[1].default_value=width
    tree.links.new(ab.outputs[0],scale.inputs[0])
    tree.links.new(scale.outputs[0],ramp.inputs[0])
    stops=ramp.color_ramp.elements
    stops[0].color=rgba('F9F8EE')
    stops[1].color=rgba(main)
    stops.new(start-.068).color=rgba(trim)
    stops.new(start).color=rgba(main)
    if double:
        stops.new(.31).color=rgba(main)
        stops.new(.41).color=rgba('F9F8EE')
    tree.links.new(ramp.outputs[0],tree.nodes.get('Principled BSDF').inputs['Base Color'])
    return m


def liveries():
    # Colour instructions only. Reuse the three shipped aircraft, including the
    # control surfaces, instead of delivering six additional aircraft meshes.
    rows=[]
    for col,(callsign,main,trim,start) in enumerate([
            ('Poppy','C42132','ED9C2C',.70),('Cove','126E94','17375D',.64)]):
        for craft,y in [('sailplane',6.9),('hang',-.2),('para',-5.1)]:
            bpy.ops.object.select_all(action='DESELECT')
            bpy.ops.import_scene.gltf(filepath=str(Path('v2/assets/gliders/'+craft+'.glb').resolve()))
            objs=[o for o in bpy.context.selected_objects if o.type=='MESH']
            keep=[o for o in objs if o.name.startswith(('near.','glass.'))]
            for o in objs:
                if o not in keep: o.hide_render=o.hide_viewport=True
            bpy.context.view_layer.update()
            width=max(abs((o.matrix_world @ v.co).x) for o in keep for v in o.data.vertices)
            assert width>3
            canopy=wing_paint(callsign+' '+craft,main,trim,start,width,col) if craft=='para' else None
            for ob in keep:
                m=ob.data
                slots=[mat.name.split('.')[0] for mat in m.materials]
                inks=['F9F8EE',main,trim,'142D40','6495AF','444A4F']
                base=len(slots)
                for c in inks: m.materials.append(paint(c,.37))
                if canopy: m.materials.append(canopy)
                for f in m.polygons:
                    mat=slots[f.material_index]
                    span=abs((ob.matrix_world @ f.center).x)/width
                    k=0
                    if mat in ('dacronLE','dacronTE','sailWing','film','under','cell','cellUnder'):
                        if span>=start: k=1
                        elif span>=start-.068: k=2
                        elif mat in ('dacronLE','cellUnder'): k=3
                        if col and .31<span<.41: k=1
                    elif mat=='sailTail': k=1
                    elif mat=='glass': k=4
                    elif mat not in ('sailBody','frame'): k=5
                    f.material_index=(len(inks) if canopy and mat in ("cell","cellUnder") else k)+base
                matx=ob.matrix_world.copy()
                ob.parent=None
                ob.matrix_world=matx
                ob.location.x+=(-8.3 if not col else 8.3)
                ob.location.y+=y
                ob.name=callsign+'.'+craft+'.'+ob.name
            rows.append(dict(pilot=callsign,craft=craft,primary=main,trim=trim,outer=start,
                             trimWidth=.068,inboard=[.31,.41] if col else None,halfSpan=round(width,3)))
    (out/'liveries.json').write_text(json.dumps(rows,indent=2)+'\n')
    cam.data.type='ORTHO'
    cam.data.ortho_scale=34
    shot('liveries',(0,-.12,55),(0,0,0),55,1440,910)
    save('liveries')


if '--wings' in sys.argv:
    liveries()
