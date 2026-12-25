# Renders the cut-out pictures of /drawer/ with Cycles, from the scans that fetch.mjs downloads.
# Usage, with bpy installed in a virtual environment: SCANS=<folder> python render.py <outdir> [names]
import bpy, sys, math, os
from mathutils import Vector, Euler
OUT = sys.argv[1]
ONLY = sys.argv[2:]
ROOT = os.environ['SCANS']
M = lambda i: os.path.join(ROOT, 'models', i, i + '.gltf')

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

# Studio cut-outs for the white page: hard key from the upper left, soft fill. The number is the turn of each object.
L = {'garden_gnome': 0, 'Megaphone_01': -40, 'security_camera_01': 35, 'vintage_binocular': 30, 'dartboard': 20, 'brass_goblets': 0,
     'metal_toolbox': 25, 'standing_chalkboard_01': 25, 'measuring_tape_01': 30, 'Television_01': 25, 'book_encyclopedia_set_01': 20,
     'fancy_picture_frame_01': 20, 'vintage_suitcase': 25, 'adjustable_wrench': 0, 'mousetrap': 30}
for i, yaw in L.items():
    if ONLY and i not in ONLY: continue
    sc = reset(640); world(sc, 1.0, 0.35); sun(-55, 48, 4.2, 6); sun(120, 25, 0.9, 30)
    p = group(load(i)); p.rotation_euler[2] = math.radians(yaw); camera(sc, 0, 7); shoot(sc, i)
