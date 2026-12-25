# Renders the cut-out sprites of the 3 directions with Cycles, from the scans that fetch.mjs downloads.
# Usage, with bpy installed in a virtual environment: SCANS=<folder> python render.py <objects|stones|blocks> <outdir> [names]
import bpy, sys, math, os
from mathutils import Vector, Euler
SET, OUT = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3:]
ROOT = os.environ['SCANS']
M = lambda i: os.path.join(ROOT, 'models', i, i + '.gltf')
T = lambda i, k, e='jpg': os.path.join(ROOT, 'textures', f'{i}_{k}.{e}')

def reset(res):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type = 'METAL'; p.get_devices()
        for d in p.devices: d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e: print('cpu', e)
    sc.cycles.samples = 96; sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
    return sc

def world(sc, v, s=1.0):
    bg = sc.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (v, v, v, 1); bg.inputs[1].default_value = s

def sun(az, el, strength, angle=2.0):
    d = bpy.data.lights.new('sun', 'SUN'); d.energy = strength; d.angle = math.radians(angle)
    o = bpy.data.objects.new('sun', d); bpy.context.collection.objects.link(o)
    o.rotation_euler = Euler((math.radians(90 - el), 0, math.radians(az)), 'XYZ')
    return o

def load(i):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=M(i))
    return [o for o in bpy.data.objects if o not in before]

def group(objs):
    meshes = [o for o in objs if o.type == 'MESH']
    root = bpy.data.objects.new('root', None); bpy.context.collection.objects.link(root)
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    lo = Vector([min(p[k] for p in pts) for k in range(3)]); hi = Vector([max(p[k] for p in pts) for k in range(3)])
    c = (lo + hi) / 2; s = 1 / max(hi - lo)
    for o in objs:
        if o.parent is None:
            o.parent = root
    root.scale = (s, s, s); root.location = -c * s
    piv = bpy.data.objects.new('piv', None); bpy.context.collection.objects.link(piv)
    root.parent = piv
    return piv

def camera(sc, az, el, scale=1.9):
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = scale
    cam = bpy.data.objects.new('c', cd); bpy.context.collection.objects.link(cam)
    a, e = math.radians(az), math.radians(el); r = 6
    cam.location = (r * math.sin(a) * math.cos(e), -r * math.cos(a) * math.cos(e), r * math.sin(e))
    cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam

def shoot(sc, name):
    sc.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True)

def concrete(tex, scale=1.0, bump=0.6):
    m = bpy.data.materials.new(tex); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,) * 3
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    def img(k, cs, e='jpg'):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(T(tex, k, e)); n.image.colorspace_settings.name = cs
        n.projection = 'BOX'; n.projection_blend = 0.15; nt.links.new(mp.outputs[0], n.inputs[0]); return n
    nt.links.new(img('Diffuse', 'sRGB').outputs[0], b.inputs['Base Color'])
    nt.links.new(img('Rough', 'Non-Color').outputs[0], b.inputs['Roughness'])
    e = 'exr' if os.path.exists(T(tex, 'nor_gl', 'exr')) else 'jpg'
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = bump
    nt.links.new(img('nor_gl', 'Non-Color', e).outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
    return m

def prim(kind, mat, dims=(1, 1, 1), rot=(0, 0, 0)):
    if kind == 'cube': bpy.ops.mesh.primitive_cube_add(size=1)
    elif kind == 'cyl': bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.5, depth=1)
    elif kind == 'sphere': bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=0.5)
    o = bpy.context.object; o.scale = dims; o.rotation_euler = [math.radians(r) for r in rot]
    if kind != 'sphere':
        bv = o.modifiers.new('b', 'BEVEL'); bv.width = 0.012; bv.segments = 3
    bpy.ops.object.shade_smooth()
    try: o.data.use_auto_smooth = True
    except Exception: pass
    for p in o.data.polygons: p.use_smooth = kind != 'cube'
    o.data.materials.append(mat); return o

if SET == 'objects':   # studio cut-outs for the white page: hard key from upper left, soft fill
    L = {'garden_gnome': 0, 'Megaphone_01': -40, 'security_camera_01': 35, 'vintage_binocular': 30, 'dartboard': 20, 'brass_goblets': 0,
         'metal_toolbox': 25, 'standing_chalkboard_01': 25, 'measuring_tape_01': 30, 'Television_01': 25, 'book_encyclopedia_set_01': 20,
         'fancy_picture_frame_01': 20, 'vintage_suitcase': 25, 'adjustable_wrench': 0, 'mousetrap': 30}
    for i, yaw in L.items():
        if ONLY and i not in ONLY: continue
        sc = reset(640); world(sc, 1.0, 0.35); sun(-55, 48, 4.2, 6); sun(120, 25, 0.9, 30)
        p = group(load(i)); p.rotation_euler[2] = math.radians(yaw); camera(sc, 0, 7); shoot(sc, i)
elif SET == 'stones':  # seen from above, raking light from the upper left, for the dark page
    L = ['rock_09', 'stone_01', 'boulder_01', 'moon_rock_01', 'moon_rock_02', 'moon_rock_03', 'moon_rock_04', 'moon_rock_05',
         'namaqualand_boulder_02', 'namaqualand_boulder_04', 'namaqualand_boulder_05']
    for i in L:
        if ONLY and i not in ONLY: continue
        for k, yaw in enumerate((0, 140) if L.index(i) < 3 else (0,)):
            sc = reset(512); world(sc, 1.0, 0.12); sun(-50, 34, 10.0, 3); sun(140, 50, 1.4, 40)
            p = group(load(i)); p.rotation_euler[2] = math.radians(yaw); camera(sc, 0, 89.9); shoot(sc, f'{i}_{k}')
elif SET == 'blocks':  # precast concrete in daylight, seen from below like the ring on the homepage
    L = [('cube_a', 'cube', 'wood_textured_concrete', (1, 1, 1), (38, 22, 30)), ('cube_b', 'cube', 'concrete_wall_008', (1, 1, 1), (0, 0, 35)),
         ('slab', 'cube', 'concrete_wall_008', (1, .34, 1.25), (0, 12, 28)), ('beam', 'cube', 'wood_textured_concrete', (.42, .42, 1.5), (14, 0, 40)),
         ('cyl', 'cyl', 'concrete_wall_008', (.8, .8, 1.1), (0, 0, 0)), ('drum', 'cyl', 'wood_textured_concrete', (1.1, 1.1, .5), (72, 0, 25)),
         ('sphere', 'sphere', 'concrete_wall_008', (1, 1, 1), (0, 0, 0)), ('cube_c', 'cube', 'concrete_wall_008', (1, .8, .7), (20, 40, 10)),
         ('cat', 'concrete_cat_statue', None, None, 35), ('barrier', 'concrete_road_barrier', None, None, 30)]
    for name, kind, tex, dims, rot in L:
        if ONLY and name not in ONLY: continue
        sc = reset(512); world(sc, 0.8, 0.1); sun(-62, 46, 7.5, 1.2); sun(100, -20, 0.5, 60)
        if tex: prim(kind, concrete(tex, 0.8, 1.6), dims, rot)
        else:
            p = group(load(kind)); p.rotation_euler[2] = math.radians(rot)
        camera(sc, 0, -12, 2.3); shoot(sc, name)
