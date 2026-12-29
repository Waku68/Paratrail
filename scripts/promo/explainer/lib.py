# 解説ふうの縦動画の3D：部品と描き出し（Blender の Python 版 bpy だけで動く。素材は読まない）
import bpy, math, os, sys, time
import numpy as np
from mathutils import Vector

W, H, FPS = 540, 960, 30
rng = np.random.default_rng(7)

def reset(samples=6, view='AgX', look='AgX - Punchy'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.denoising_prefilter = 'FAST'; s.cycles.denoising_quality = 'BALANCED'
    s.cycles.max_bounces = 3; s.cycles.diffuse_bounces = 1; s.cycles.glossy_bounces = 1; s.cycles.transparent_max_bounces = 6
    s.cycles.sample_clamp_indirect = 2; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.render.use_persistent_data = True
    s.render.resolution_x, s.render.resolution_y = W, H
    s.view_settings.view_transform = view; s.view_settings.look = look
    s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 96
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); s.collection.objects.link(o); s.camera = o
    c.sensor_fit = 'VERTICAL'; c.sensor_height = 36
    return s

def rgb(h, k=1.0):
    h = h.lstrip('#'); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(k * (x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in v) + (1,)

def sky(low, high, k=1.0, stars=0):
    """上下で色が変わる空。stars は星の明るさ"""
    n = bpy.context.scene.world.node_tree; n.nodes.clear(); N = n.nodes.new; L = n.links.new
    g = N('ShaderNodeTexCoord'); sp = N('ShaderNodeSeparateXYZ'); L(g.outputs['Generated'], sp.inputs[0])
    r = N('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .0; r.color_ramp.elements[1].position = .55
    r.color_ramp.elements[0].color = rgb(low); r.color_ramp.elements[1].color = rgb(high)
    L(sp.outputs[2], r.inputs[0]); b = N('ShaderNodeBackground'); b.inputs[1].default_value = k; L(r.outputs[0], b.inputs[0])
    o = N('ShaderNodeOutputWorld')
    if stars:
        v = N('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 130; L(g.outputs['Generated'], v.inputs['Vector'])
        m = N('ShaderNodeMath'); m.operation = 'LESS_THAN'; m.inputs[1].default_value = .045; L(v.outputs['Distance'], m.inputs[0])
        m2 = N('ShaderNodeMath'); m2.operation = 'MULTIPLY'; m2.inputs[1].default_value = stars; L(m.outputs[0], m2.inputs[0])
        e = N('ShaderNodeBackground'); e.inputs[0].default_value = (.85, .9, 1, 1); L(m2.outputs[0], e.inputs[1])
        a = N('ShaderNodeAddShader'); L(b.outputs[0], a.inputs[0]); L(e.outputs[0], a.inputs[1]); L(a.outputs[0], o.inputs[0])
    else: L(b.outputs[0], o.inputs[0])
    return b

def mat(color, rough=.55, metal=0, emit=0, fog=None):
    """fog=(色, 近い, 遠い)：遠いほど空の色にとける"""
    m = bpy.data.materials.new('m'); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']; c = rgb(color) if isinstance(color, str) else color
    b.inputs['Base Color'].default_value = c; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = emit
    if fog:
        N = n.nodes.new; L = n.links.new; cd = N('ShaderNodeCameraData'); mr = N('ShaderNodeMapRange')
        mr.inputs[1].default_value, mr.inputs[2].default_value = fog[1], fog[2]; L(cd.outputs['View Distance'], mr.inputs[0])
        e = N('ShaderNodeEmission'); e.inputs[0].default_value = rgb(fog[0]); mx = N('ShaderNodeMixShader')
        L(mr.outputs[0], mx.inputs[0]); L(b.outputs[0], mx.inputs[1]); L(e.outputs[0], mx.inputs[2]); L(mx.outputs[0], n.nodes['Material Output'].inputs[0])
    return m

def emission(m): return m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']

def mesh(verts, faces, m, parent=None, smooth=True, name='o'):
    d = bpy.data.meshes.new(name); d.from_pydata([tuple(map(float, v)) for v in verts], [], faces); d.update()
    if smooth: d.polygons.foreach_set('use_smooth', [True] * len(d.polygons))
    o = bpy.data.objects.new(name, d); bpy.context.scene.collection.objects.link(o); d.materials.append(m)
    if parent: o.parent = parent
    return o

def empty(parent=None):
    o = bpy.data.objects.new('e', None); bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o

def lathe(prof, m, parent=None, n=32, sq=None, axis='x'):
    """prof = [(x, 半径, 中心の高さ)]。sq を入れると角の丸い四角の断面（1 より小さいほど四角い）"""
    v, f = [], []
    for x, r, z in prof:
        ry, rz = r if isinstance(r, tuple) else (r, r)
        for i in range(n):
            a = 2 * math.pi * i / n; c, s = math.cos(a), math.sin(a)
            if sq: c = math.copysign(abs(c) ** sq, c); s = math.copysign(abs(s) ** sq, s)
            v.append((x, ry * c, z + rz * s) if axis == 'x' else (ry * c, rz * s, x))
    for k in range(len(prof) - 1):
        for i in range(n):
            j = (i + 1) % n; f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    f.append(tuple(range(n))[::-1]); f.append(tuple((len(prof) - 1) * n + i for i in range(n)))
    return mesh(v, f, m, parent)

def slab(root, tip, th, m, parent=None):
    """翼：root・tip は (前の点, 後ろの点)。それぞれ厚みをつけてつなぐ"""
    v = []
    for (a, b), t in ((root, th), (tip, th * .35)):
        a, b = Vector(a), Vector(b); up = Vector((0, 0, 1)) if abs(Vector(root[0]).z - Vector(tip[0]).z) < abs(Vector(root[0]).y - Vector(tip[0]).y) else Vector((0, 1, 0))
        for u, h in ((0, .15), (.12, .8), (.35, 1), (1, .08)): v.append(a.lerp(b, u) + up * t * h)
        for u, h in ((1, .08), (.35, .7), (.12, .6), (0, .15)): v.append(a.lerp(b, u) - up * t * h)
    f = [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)] + [tuple(range(8))[::-1], tuple(range(8, 16))]
    o = mesh(v, f, m, parent); return o

def box(c, s, m, parent=None, bev=0):
    x, y, z = [k / 2 for k in s]; v = [(c[0] + a * x, c[1] + b * y, c[2] + d * z) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]
    o = mesh(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, parent, smooth=bool(bev))
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 4; b.harden_normals = False
    return o

def ball(c, r, m, parent=None, n=32):
    r = r if isinstance(r, tuple) else (r, r, r); k = n // 2; prof = [(-math.cos(math.pi * i / k), max(math.sin(math.pi * i / k), 1e-3), 0) for i in range(k + 1)]
    o = lathe(prof, m, parent, n, axis='z'); o.scale = r; o.location = c; return o

def tube(pts, r, m, parent=None):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 3; s = c.splines.new('NURBS'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    s.use_endpoint_u = True; s.order_u = min(4, len(pts)); s.resolution_u = 10; c.materials.append(m)
    o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o

def light(kind, loc, power, color='#ffffff', size=1, parent=None, to=None, spot=60):
    l = bpy.data.lights.new('l', kind); l.energy = power; l.color = rgb(color)[:3]
    if kind == 'AREA': l.size = size
    elif kind == 'SUN': l.angle = size
    else: l.shadow_soft_size = size
    if kind == 'SPOT': l.spot_size = math.radians(spot); l.spot_blend = .6
    o = bpy.data.objects.new('l', l); bpy.context.scene.collection.objects.link(o); o.location = loc
    if to is not None: o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if parent: o.parent = parent
    return o

def look(loc, to, lens=35, roll=0, dof=None):
    c = bpy.context.scene.camera; c.location = loc; q = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y')
    c.rotation_euler = q.to_euler(); c.rotation_euler.rotate_axis('Z', roll); c.data.lens = lens; c.data.clip_end = 5000
    if dof: c.data.dof.use_dof = True; c.data.dof.focus_distance = dof[0]; c.data.dof.aperture_fstop = dof[1]
    else: c.data.dof.use_dof = False

def noise(x, y, seed=0):
    r = np.random.default_rng(seed); g = r.random((64, 64)); xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - xi, y - yi
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); p = lambda a, b: g[a % 64, b % 64]
    return (p(xi, yi) * (1 - u) + p(xi + 1, yi) * u) * (1 - v) + (p(xi, yi + 1) * (1 - u) + p(xi + 1, yi + 1) * u) * v

def terrain(size, n, fn, m, center=(0, 0, 0)):
    a = np.linspace(-.5, .5, n); X, Y = np.meshgrid(a * size[0], a * size[1], indexing='ij'); Z = fn(X + center[0], Y + center[1])
    v = np.stack([X + center[0], Y + center[1], Z + center[2]], -1).reshape(-1, 3); i = np.arange(n * n).reshape(n, n)
    f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4).tolist(); return mesh(v, f, m)

def puffs(X, Y, s, seed):
    """丸がすきまなく並んだ高さ（雲のふくらみ）"""
    r = np.random.default_rng(seed); jx, jy = r.random((64, 64)), r.random((64, 64)); jr = .75 + .5 * r.random((64, 64)); x, y = X / s, Y / s; xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); h = np.zeros_like(x)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            i, j = (xi + a) % 64, (yi + b) % 64; d = ((x - xi - a - jx[i, j]) ** 2 + (y - yi - b - jy[i, j]) ** 2) / jr[i, j] ** 2; h = np.maximum(h, np.sqrt(np.maximum(0, 1 - d)) * jr[i, j])
    return h

def clouds(color, fog, z=-20, size=(620, 460), n=(900, 670), h=1.0):
    """雲の海。帰り値を x に動かすと流れる"""
    X, Y = np.meshgrid(np.linspace(-.36, .64, n[0]) * size[0], np.linspace(-.5, .5, n[1]) * size[1], indexing='ij')
    big = noise(X / 60 + 20, Y / 60 + 20, 11); wx, wy = X + 5 * noise(X / 9 + 30, Y / 9 + 30, 5), Y + 5 * noise(X / 9 + 30, Y / 9 + 30, 6)
    Z = (big - .5) * 26 + 9 * puffs(wx, wy, 21, 1) + 4.2 * puffs(wx, wy, 9.5, 2) + 1.9 * puffs(X, Y, 4.3, 3) + .8 * puffs(X, Y, 2, 4) * (np.abs(Y) < 90)
    Z = Z * h; v = np.stack([X, Y, Z + z - 8], -1).reshape(-1, 3); i = np.arange(n[0] * n[1]).reshape(n)
    f = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); d = bpy.data.meshes.new('sea'); d.vertices.add(len(v)); d.vertices.foreach_set('co', v.ravel()); d.loops.add(f.size); d.loops.foreach_set('vertex_index', f.ravel().astype(np.int32)); d.polygons.add(len(f)); d.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); d.update(calc_edges=True); d.polygons.foreach_set('use_smooth', [True] * len(f))
    m = mat(color, 1, fog=fog); d.materials.append(m); o = bpy.data.objects.new('sea', d); bpy.context.scene.collection.objects.link(o); return o

ease = lambda x: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, x)))
mix = lambda a, b, u: a + (b - a) * u
def vmix(a, b, u): return tuple(mix(p, q, u) for p, q in zip(a, b))

def shoot(name, frames, update, out, only=None, step=1):
    """step=2 は動きの遅い場面（1つおきに描いて、まとめるときに間を補う）。1コマずつ update(t) してから描く。only でそのコマだけ（見本用）"""
    os.makedirs(out, exist_ok=True); s = bpy.context.scene
    for i in (only if only is not None else range(0, frames, step)):
        p = f'{out}/{name}-{i:04d}.jpg'
        if only is None and os.path.exists(p): continue
        update(i / FPS); s.render.filepath = p; t = time.time(); bpy.ops.render.render(write_still=True); print('frame', name, i, round(time.time() - t, 1), flush=True)
