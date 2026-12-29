# 円をえがくフグの動画（日本語）の3D。せりふの一言ごとに1カット（f01〜f20）。長さは実物の10倍：フグ 1.2、巣の直径 20
# 使い方：puffer.py <書き出すフォルダ> <plan.json> <f01,f02… か all> [コマ番号,…（見本）]
import road
from road import *

PCT = True   # 見本のコマは、長さの何%かで指定する
R1, BLUE = 10.0, '#0f6fae'
def nest(x, y, p=1.0, wear=0.0):
    """巣の高さ。外がわに放射の山と谷が二重、まんなかは細かい模様。p はできぐあい（外から順に）、wear はくずれぐあい"""
    r = np.hypot(x, y); a = np.arctan2(y, x); n = 28; saw = np.abs(np.sin(a * n / 2)) ** .75
    band_ = lambda c, w: np.exp(-((r - c) / w) ** 2); ring_ = band_(8.6, 1.25) * 1.45 + band_(5.9, 1.0) * 1.15; rid = ring_ * (.12 + .88 * saw)
    base = -.4 * np.exp(-((r - 7.3) / 3.4) ** 4); mz = .24 * np.sin(x * 3.2 + 2.2 * np.sin(y * 1.7)) * np.sin(y * 3.0 + 2.0 * np.sin(x * 1.9)) * (r < 4.4) * np.clip((4.4 - r) / .8, 0, 1)
    g = np.clip(p * 1.35 - .35 * (1 - np.clip(r / R1, 0, 1)), 0, 1) if np.isscalar(p) else p; h = (rid + base + mz * np.clip(g * 2 - 1, 0, 1)) * g
    return h * (1 - wear) + .05 * noise(x * 1.1 + 90, y * 1.1 + 90, 3) + .03 * np.sin(x * 1.7 + .6 * np.sin(y * .6)) * (r > R1 + 1)
def sandmat(fog=(BLUE, 8, 46), caus=.16):
    """砂。水面からの光のあみ目がゆれる。帰り値の 2 つめを動かすと、あみ目が動く"""
    m = mat('#d9bd84', .95, fog=fog); n = m.node_tree; N, L = n.nodes.new, n.links.new; b = n.nodes['Principled BSDF']; tc = N('ShaderNodeNewGeometry'); v = N('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = .55; se = N('ShaderNodeSeparateXYZ'); co = N('ShaderNodeCombineXYZ'); L(tc.outputs['Position'], se.inputs[0]); L(se.outputs[0], co.inputs[0]); L(se.outputs[1], co.inputs[1]); L(co.outputs[0], v.inputs['Vector']); mr = N('ShaderNodeMapRange'); mr.inputs[1].default_value, mr.inputs[2].default_value, mr.inputs[3].default_value, mr.inputs[4].default_value = .62, .92, 0, caus; L(v.outputs['Distance'], mr.inputs[0]); b.inputs['Emission Color'].default_value = rgb('#dff8ff'); L(mr.outputs[0], b.inputs['Emission Strength'])
    cr = N('ShaderNodeValToRGB'); hz = N('ShaderNodeMapRange'); hz.inputs[1].default_value, hz.inputs[2].default_value = -.45, 1.3; L(se.outputs[2], hz.inputs[0]); L(hz.outputs[0], cr.inputs[0]); e = cr.color_ramp.elements; e[0].color = rgb('#6d5a3a'); e[1].color = rgb('#fff3cf'); q = e.new(.27); q.color = rgb('#d9bd84'); L(cr.outputs[0], b.inputs['Base Color'])   # 谷は暗く、山は明るく
    t = N('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 9; L(tc.outputs['Position'], t.inputs['Vector']); bp = N('ShaderNodeBump'); bp.inputs['Strength'].default_value = .35; bp.inputs['Distance'].default_value = .1; L(t.outputs[0], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal']); return m, co.inputs[2]
class Floor:
    def __init__(s, size=34, n=420, fog=(BLUE, 9, 60), p=1.0, wear=0., center=(0, 0), caus=.16):
        a = np.linspace(-size / 2, size / 2, n); s.X, s.Y = np.meshgrid(a + center[0], a + center[1], indexing='ij'); s.m, s.w = sandmat(fog, caus); s.o = terrain((size, size), n, lambda x, y: 0 * x, s.m, (*center, 0)); s.set(p, wear)
        box((0, 0, -.7), (400, 400, .1), mat('#d9bd84', .95, fog=fog))
    def set(s, p=1., wear=0., extra=None): Z = nest(s.X, s.Y, p, wear); Z = Z if extra is None else Z + extra; s.o.data.vertices.foreach_set('co', np.stack([s.X, s.Y, Z], -1).ravel()); s.o.data.update()
def sea(k=1.0, fog=BLUE): sky(fog, '#3fb4ea', .62 * k); light('SUN', (0, 0, 0), 5.2 * k, '#fff4dc', .04, None, (.9, .45, -.8))
def shells(n=46, seed=3):
    """山の上に貝がらとサンゴのかけら"""
    r = np.random.default_rng(seed); M = [mat(c, .5) for c in ('#ffffff', '#ffd9cf', '#f4ecd8', '#ffb8a8')]; S = []
    for i in range(n): k = 2 * math.pi * (i % 28 + .5) / 28; d = 8.6 + r.uniform(-.7, .9) if i < 28 else 5.9 + r.uniform(-.5, .5); x, y = d * math.cos(k), d * math.sin(k); o = shell(M[i % 4], r.uniform(.16, .3)); o.location = (x, y, float(nest(np.array(x), np.array(y))) + .06); o.rotation_euler = r.uniform((-.5, -.5, 0), (.5, .5, 6)); S.append(o)
    return S
def shell(m, s=1.0, parent=None):
    """二枚貝：おうぎ形に、すじ"""
    a = np.linspace(-1.15, 1.15, 23); v = [(0, 0, 0)]; v += [(math.sin(q) * (1 + .05 * (i % 2)), math.cos(q) * (1 + .05 * (i % 2)), .06 * (i % 2)) for i, q in enumerate(a)]; v += [(x * .55, y * .55, .34 + z) for x, y, z in v[1:]]; n = len(a); f = [(1 + i, 2 + i, 2 + n + i, 1 + n + i) for i in range(n - 1)] + [(0, 1 + n + i + 1, 1 + n + i) for i in range(n - 1)]; o = mesh(v, f, m, parent); o.scale = (s,) * 3; return o
def fish(col='#a9885a', girl=False):
    """アマミホシゾラフグふう：背は茶に白い星、腹は白。頭は -y。長さ 1.2"""
    P = empty(); B = empty(P); m = mat(col, .45); n = m.node_tree; N, L = n.nodes.new, n.links.new; b = n.nodes['Principled BSDF']; tc = N('ShaderNodeTexCoord'); v = N('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 7.5; L(tc.outputs['Object'], v.inputs['Vector']); c = N('ShaderNodeMapRange'); c.inputs[1].default_value, c.inputs[2].default_value, c.inputs[3].default_value, c.inputs[4].default_value = .2, .26, 1, 0; L(v.outputs['Distance'], c.inputs[0]); mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = rgb(col); mx.inputs[7].default_value = rgb('#fbf7ea'); L(c.outputs[0], mx.inputs[0])
    sp = N('ShaderNodeSeparateXYZ'); L(tc.outputs['Object'], sp.inputs[0]); q = N('ShaderNodeMapRange'); q.inputs[1].default_value, q.inputs[2].default_value, q.inputs[3].default_value, q.inputs[4].default_value = -.1, .0, 1, 0; L(sp.outputs[2], q.inputs[0]); m2 = N('ShaderNodeMix'); m2.data_type = 'RGBA'; m2.inputs[7].default_value = rgb('#fdfaf2'); L(mx.outputs[2], m2.inputs[6]); L(q.outputs[0], m2.inputs[0]); L(m2.outputs[2], b.inputs['Base Color'])
    prof = [(-.6, .05), (-.57, .1), (-.5, .155), (-.38, .225), (-.22, .28), (-.04, .295), (.12, .265), (.28, .185), (.42, .1), (.5, .07)]; o = lathe([(y, (r * 1.05, r * .98), 0) for y, r in prof], m, B, 36); o.rotation_euler = (0, 0, math.pi / 2); o.data.transform(__import__('mathutils').Matrix.Rotation(math.pi / 2, 4, 'Z')); o.rotation_euler = (0, 0, 0)
    fm = mat('#f3d79a', .6); lm = mat(col, .5); D = {'root': P, 'body': B, 'fin': [], 'pup': [], 'lid': []}; T = empty(B); T.location = (0, .48, 0); t = mesh([(0, 0, .05), (0, .3, .19), (0, .34, 0), (0, .3, -.19), (0, 0, -.05)], [(0, 1, 2, 3, 4)], fm, T); t.modifiers.new('s', 'SOLIDIFY').thickness = .02; D['tail'] = T
    for x in (1, -1):
        F = empty(B); F.location = (x * .27, -.14, -.02); f = mesh([(0, -.06, .07), (x * .2, .03, .13), (x * .25, .13, .02), (x * .19, .15, -.1), (0, .05, -.08)], [(0, 1, 2, 3, 4)], fm, F); f.modifiers.new('s', 'SOLIDIFY').thickness = .015; D['fin'].append(F)
        ball((x * .175, -.37, .12), (.085, .085, .09), mat('#fffdf6', .12), B, 24); q = ball((x * .215, -.425, .13), (.042, .034, .048), mat('#0d0b10', .1), B, 18); D['pup'].append(q); l = ball((x * .175, -.368, .125), (.092, .091, .096), lm, B, 20); l.hide_render = True; D['lid'].append(l)
        if girl:
            for k in range(3): tube([(x * (.2 + .02 * k), -.43 + .03 * k, .2), (x * (.23 + .035 * k), -.46 + .03 * k, .265)], .007, mat('#1a1014', .4), B)
        D.setdefault('brow', []).append(tube([(x * .11, -.45, .235), (x * .18, -.46, .25), (x * .245, -.42, .235)], .014, mat('#4a3520', .8), B))
    for z, y in ((.2, .2),): t = mesh([(0, 0, 0), (0, .06, .17), (0, .2, .14), (0, .14, -.03)], [(0, 1, 2, 3)], fm, B); t.location = (0, y, z); t.modifiers.new('s', 'SOLIDIFY').thickness = .02; D['dors'] = t
    D['mouth'] = ball((0, -.605, -.03), (.05, .03, .04), mat('#d98a86' if not girl else '#e0405a', .5), B, 20); ball((0, -.622, -.03), (.028, .022, .022), mat('#3a1518', .6), B, 16); box((0, -.632, -.018), (.03, .012, .018), mat('#ffffff', .3), B)
    D['drop'] = [ball((x * .1, -.42, .3), (.018, .018, .03), mat('#bfe9ff', .05), B, 12) for x in (1, -1)]
    for d in D['drop']: d.hide_render = True
    return D
def swim(D, t, f=5, k=1.0):
    D['tail'].rotation_euler = (0, 0, .5 * k * math.sin(2 * math.pi * f * .5 * t)); [setattr(F, 'rotation_euler', (0, s * (.2 + .55 * k * math.sin(2 * math.pi * f * t)), s * .25)) for s, F in zip((1, -1), D['fin'])]
def eyes(D, x=0, z=0, lid=0):
    for s, q in zip((1, -1), D['pup']): q.location = (s * .215 + x, -.425 + abs(x) * .3, .13 + z)
    for l in D['lid']: l.hide_render = lid < .05; l.rotation_euler = (0, 0, 0); l.scale = (.092, .091, .096); l.location.z = .125 + .1 * (1 - lid)
def fbrow(D, up=0, tilt=0): [(setattr(b, 'location', (0, -.004, up)), setattr(b, 'rotation_euler', (0, s * tilt, 0))) for s, b in zip((1, -1), D['brow'])]
def motes(n=70, box_=((-6, -6, 0), (6, 6, 6)), seed=1, s=.03): r = np.random.default_rng(seed); m = mat('#d9f6ff', .5, 0, .8); return [(ball((0, 0, 0), s * r.uniform(.4, 1), m, None, 6), *r.uniform(*box_), r.uniform(0, 6)) for _ in range(n)]
def drift(M, t):
    for o, x, y, z, p in M: o.location = (x + .2 * math.sin(t + p), y + .1 * math.sin(t * .7 + p), z + .15 * math.sin(t * .8 + p * 2))
def dust(n, seed=2, c='#e9dcb9'): r = np.random.default_rng(seed); m = mat(c, .95); return [(ball((0, 0, 0), 1, m, None, 8), *r.uniform((-1, -1, .2, 0, .4), (1, 1, 1, 1, 1))) for _ in range(n)]
def f01(T):   # 海の底へおりていくと、まるい模様
    sea(); F = Floor(40, 460, (BLUE, 4, 62)); shells(); M = motes(60, ((-8, -9, 2), (8, 8, 18)), 1, .05)
    def u(t): F.w.default_value = t * .8; k = 1 - (1 - min(1, t / (T * 1.05))) ** 2.2; drift(M, t); look((mix(3, 0, k), mix(-27, -13.5, k), mix(7, 25, k)), (0, mix(4, -.4, k), 0), mix(23, 27, k), mix(.35, -.12, k))
    return u, 2

def f02(T):   # ミステリーサークルといえば：円盤
    sky('#1c2a55', '#080b1e', .9, 3); fog = ('#1c2a55', 20, 70); F = Floor(40, 420, fog, caus=0); light('SUN', (0, 0, 0), .5, '#9fb4ff', .2, None, (.3, .5, -1)); U = empty(); me, gl = mat('#c3cad8', .2, .9), mat('#9ffbe0', .1, 0, 1.6); lathe([(-.5, 1.4, 0), (-.25, 3.4, 0), (0, 4.0, 0), (.25, 3.2, 0), (.6, 1.6, 0)], me, U, 48, axis='z'); ball((0, 0, .5), (1.5, 1.5, 1.3), gl, U, 28); LT = [ball((3.5 * math.cos(a), 3.5 * math.sin(a), -.16), .22, mat('#fff2a0' if i % 2 else '#ff7ad0', .5, 0, 9), U, 12) for i, a in enumerate(np.arange(0, 6.28, .524))]; bm = mat('#a8ffe6', 1, 0, 1.4); bm.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .13; lathe([(-10.5, 8.2, 0), (-.4, 1.3, 0)], bm, U, 40, axis='z'); L = light('SPOT', (0, 0, 9), 26000, '#a8ffe6', 1, None, (0, 0, 0), 84)
    def u(t): g = back(t / .3); U.location = (mix(16, 0, g), 4 * (1 - g), 10 + .3 * math.sin(t * 5)); U.rotation_euler = (.06 * math.sin(t * 6), .3 * (1 - g), t * 3); L.location = (U.location.x, U.location.y, 9.4); L.data.energy = 26000 * ease((t - .1) / .15); k = ease(t / T); look((mix(-5, -2, k), mix(-25, -22, k), mix(5.5, 7.5, k)), (0, 0, 4.4), 25, .05)
    return u, 1

def f03(T):   # 描いたのは12センチのフグ：ものさしにのる
    sea(); F = Floor(30, 380, (BLUE, 8, 40)); f = fish(); w = mat('#ffd84a', .5); d = mat('#2a2110', .7); R_ = empty(); R_.location = (0, 1.7, 0); box((0, 0, .32), (1.9, .05, .42), w, R_, .02)
    for i in range(16): q = -.75 + i * .1; box((q, -.03, .45 - (.05 if i % 5 else .0)), (.012, .012, .1 if i % 5 else .19), d, R_)
    for i, k in enumerate((0, 5, 10, 15)): o = txt(str(k), .13, d, R_, .003); o.rotation_euler = (math.pi / 2, 0, 0); o.location = (-.75 + k * .1, -.03, .22)
    M = motes(40, ((-3, -2, 0), (3, 6, 4))); light('AREA', (-1.5, -2.5, 3), 130, '#ffffff', 1.5, None, (0, 1.6, .8)); f['root'].rotation_euler = (0, 0, math.pi / 2); at = Vector((.05, 1.35, .92))
    def u(t):
        F.w.default_value = t; g = back(t / .35); f['root'].location = (mix(3.4, at.x - .02, g), at.y, at.z + .03 * math.sin(t * 6)); swim(f, t, 6); drift(M, t); y = ease((t - T * .52) / .25); f['root'].rotation_euler = (0, 0, mix(-math.pi / 2, -.25, y)); eyes(f, 0, 0, .9 if T * .8 < t < T * .8 + .1 else 0); fbrow(f, .02 * y, .1); f['body'].rotation_euler = (0, .05 * math.sin(t * 5), 0)
        p, l = zoom(t, T, (.4, -2.4, 1.2), (.05, -1.15, .98), 28, 30); look(p, (.02, 1.6, .72), l, mix(.06, -.03, t / T))
    return u, 2

def f04(T):   # オスがたった1匹：広い砂の上に、ぽつん
    sea(); F = Floor(40, 300, (BLUE, 7, 40), 0.); f = fish(); hat = mat('#ffc928', .35); H = empty(f['body']); H.location = (0, -.22, .25); ball((0, 0, 0), (.23, .25, .17), hat, H, 28); lathe([(-.02, (.27, .31), -.0), (.01, (.27, .31), 0)], hat, H, 32, axis='z').location = (0, -.04, -.0); box((0, 0, .15), (.06, .4, .06), hat, H, .02); M = motes(50, ((-4, -4, 0), (4, 6, 5))); light('AREA', (-1, -3, 3), 130, '#ffffff', 1.5, None, (0, 0, .8))
    def u(t): F.w.default_value = t; g = back(t / .3); f['root'].location = (0, 0, mix(4.0, .8, g) + .03 * math.sin(t * 7)); f['root'].rotation_euler = (0, 0, .35 - .2 * t); swim(f, t, 6); eyes(f, 0, 0, .25); fbrow(f, -.015, -.3); drift(M, t); p, l = zoom(t, T, (.5, -2.0, .75), (.2, -2.6, .75), 30, 27); look(p, (0, 0, .92), l, .05)
    return u, 2

def f05(T):   # 約1週間：上から早送りで、模様ができていく
    sea(); F = Floor(26, 400, (BLUE, 6, 74), 0.); f = fish(); f['root'].scale = (1.6,) * 3; A = np.arctan2(F.Y, F.X); R_ = np.hypot(F.X, F.Y); G = dust(24)
    def u(t):
        v = min(1, t / (T * .92)); w = v * 5; a0 = (w * 2 * math.pi) % (2 * math.pi) - math.pi; lead = ((a0 - A) % (2 * math.pi)) / (2 * math.pi); p = np.clip((w - lead + .0) / 4.2 + (R_ / 14) * v * .6, 0, 1) * np.clip(v * 7, 0, 1); F.set(p); F.w.default_value = t * 5; d = 7.4 + 1.6 * math.sin(w * 40); x, y = d * math.cos(a0), d * math.sin(a0); f['root'].location = (x, y, 1.0); f['root'].rotation_euler = (0, 0, a0 + math.pi / 2 + (math.pi if math.cos(w * 40) < 0 else 0) * 0 + math.pi / 2); swim(f, t, 8)
        for i, (o, a, b, c, q, s) in enumerate(G): z = (t * 3 + q) % 1; o.location = (x + a * 1.2 * z, y + b * 1.2 * z, .3 + c * z); o.scale = (.2 * s * (1 - z),) * 3
        look((0, -5.5, 27), (0, -1.6, 0), 28, .25 * t)
    return u, 1

def f06(T):   # ヒレと体で掘る：低いカメラへ、砂をまき上げて進んでくる
    sea(); F = Floor(16, 420, (BLUE, 6, 30), 0.); f = fish(); G = dust(110, 5); light('AREA', (-1, -4, 2.5), 120, '#ffffff', 1.5, None, (0, 0, .5)); nz_ = noise(F.X * 3, F.Y * 3, 8)
    def u(t):
        y = 2.7 - 3.1 * t / T; W_ = np.abs(F.X); on = 1 / (1 + np.exp(-(F.Y - y - .1) * 6)); F.set(0., 0., on * (-.42 * np.exp(-(W_ / .42) ** 2) + .4 * np.exp(-((W_ - .85) / .3) ** 2) * (.7 + .5 * nz_))); F.w.default_value = t; f['root'].location = (.05 * math.sin(t * 22), y, .16 + .04 * math.sin(t * 25)); f['root'].rotation_euler = (.12, .16 * math.sin(t * 22), .12 * math.sin(t * 18)); swim(f, t, 9, 1.4); eyes(f, 0, 0, .3); fbrow(f, -.02, -.4)
        for o, a, b, c, q, s in G: z = (t * 1.9 + q) % 1; o.location = (math.copysign(.25 + abs(a) * 1.3 * z, a), y + .1 + (b + .8) * .9 * z, .05 + c * 1.5 * z - .9 * z * z); o.scale = (.06 * s * (1 + z) * (1 - z) ** .5,) * 3
        k = ease(t / T); look((mix(.7, .35, k), mix(-2.6, -2.1, k), mix(.5, .4, k)), (0, y * .5, .35), 26, mix(.1, -.04, k))
    return u, 1

def f07(T):   # 貝がらを口にくわえて、山のてっぺんに飾る
    sea(); F = Floor(16, 460, (BLUE, 6, 30), 1., 0., (0, -8.6)); f = fish(); pk = mat('#ffb3a4', .4); wh = mat('#ffffff', .45); a0 = -math.pi / 2 - math.pi / 28 * 1; zt = lambda x, y: float(nest(np.array(x), np.array(y))); S = []
    for i in range(-5, 6):
        k = a0 + i * 2 * math.pi / 28
        for d in (8.2, 8.9): x, y = d * math.cos(k), d * math.sin(k); s = shell([wh, pk, mat('#ffe7b0', .5)][abs(i + int(d)) % 3], .15); s.location = (x, y, zt(x, y) + .02); s.rotation_euler = (.9, 0, i * 1.3); s.hide_render = i == 0
    x0, y0 = 8.6 * math.cos(a0), 8.6 * math.sin(a0); H = shell(pk, .24); Z0 = zt(x0, y0); light('AREA', (-1.5, -12, 3), 90, '#ffffff', 1.5, None, (0, -8.6, .8)); M = motes(40, ((-3, -11, 0), (3, -4, 4))); st = mat('#fff6c0', .5, 0, 6); SP = [ball((0, 0, 0), .03, st, None, 8) for _ in range(8)]; hit = T * .5
    def u(t):
        F.w.default_value = t; k = ease(t / hit); b = ease((t - hit - .06) / .3); f['root'].location = (x0 + mix(1.6, .5, k) + .35 * b, y0 + .25, Z0 + mix(1.1, .36, k) + .15 * b); f['root'].rotation_euler = (mix(0, .15, k) * (1 - b), 0, mix(-1.5, -1.35, k) + .75 * b); swim(f, t, 6); f['root'].rotation_euler.z -= .1; m = f['root'].matrix_basis.copy(); hd = Vector(f['root'].location) + f['root'].rotation_euler.to_matrix() @ Vector((0, -.72, -.05)); H.location = hd if t < hit else (x0 - .06, y0 + .1, Z0 + .1 * math.exp(-(t - hit) * 14) + .05); H.rotation_euler = (1.35, .2, .2) if t >= hit else (1.2, .5 * math.sin(t * 6), .2); eyes(f, 0, 0, .0 if t < hit + .4 else .75); fbrow(f, .02, .15); drift(M, t)
        for i, o in enumerate(SP): q = max(0, t - hit); a = i * .785; o.hide_render = q <= 0 or q > .45; o.location = (x0 + math.cos(a) * q * 1.9, y0 - .15, Z0 + .3 + math.sin(a) * q * 1.9)
        z = ease(t / T); look((x0 + mix(-.8, .1, z), y0 - mix(3.0, 2.3, z), Z0 + mix(1.0, .85, z)), (x0 + .42, y0, Z0 + .4), 29, mix(-.06, .05, z))
    return u, 2

def f08(T):   # メスがのぞきにくる。オスは汗だく
    sea(); F = Floor(24, 420, (BLUE, 7, 34)); f = fish(); g = fish('#b8794f', True); shells(); light('AREA', (-1.5, -4, 3.5), 170, '#ffffff', 2, None, (0, 0, .8)); M = motes(50, ((-4, -4, 0), (4, 8, 5)))
    for d in f['drop']: d.hide_render = False
    def u(t):
        F.w.default_value = t; k = back((t - .15) / .4) if t > .15 else 0; g['root'].location = (mix(4, .56, k), mix(1.6, .1, k), 1.05 + .04 * math.sin(t * 6)); g['root'].rotation_euler = (0, 0, .15 - .5 * ease((t - .7) / .3)); f['root'].location = (-.58 + .015 * math.sin(t * 60), 0, .8); f['root'].rotation_euler = (0, 0, .15 + .35 * ease((t - .4) / .2)); swim(f, t, 8, .7); swim(g, t, 5); eyes(f, .02 * ease((t - .4) / .2), 0); fbrow(f, .035, .4); eyes(g, mix(.02, -.02, ease((t - .6) / .2)), -.02, .3); fbrow(g, .02 * math.sin(t * 5), -.1); drift(M, t)
        for i, d in enumerate(f['drop']): d.location.z = .3 - .2 * ((t * 1.6 + i * .5) % 1)
        z = ease(t / T); look((mix(-.5, .15, z), mix(-4.0, -3.4, z), mix(1.3, 1.15, z)), (0, 0, .98), 30, mix(.05, -.04, z))
    return u, 2

def f09(T):   # まんなかに産卵：ふたりと、ハートと、きらきらした卵
    sea(1.05, '#1b86c4'); F = Floor(26, 420, ('#1b86c4', 12, 80)); f = fish(); g = fish('#b8794f', True); shells(); light('AREA', (-2, -4, 5), 260, '#fff2f4', 2, None, (0, 0, .5)); r = np.random.default_rng(4); em = mat('#fff3b8', .15, 0, 1.4); E_ = [(ball((0, 0, 0), .05, em, None, 10), .75 * math.sqrt(r.random()), r.uniform(0, 6.3), r.uniform(0, .5)) for _ in range(90)]; rd = mat('#ff4d74', .4, 0, .8); H = [(heart(r.uniform(.12, .26), rd), *r.uniform((-1.6, -.8, 0, 0), (1.6, 1.0, 1, 6))) for _ in range(16)]
    def u(t):
        F.w.default_value = t; j = .03 * math.sin(t * 50); f['root'].location = (-.42 + j, .0, .42); g['root'].location = (.42 - j, .0, .4); f['root'].rotation_euler = (.1, 0, .35); g['root'].rotation_euler = (.1, 0, -.35); swim(f, t, 8); swim(g, t, 8); eyes(f, 0, 0, .8); eyes(g, 0, 0, .8); fbrow(f, .03, .15); fbrow(g, .03, .15)
        for o, d, a, q in E_: k = back(max(0, t - q - .15) / .2) if t > q + .15 else .001; o.scale = (k * .05,) * 3; o.location = (d * 1.7 * math.cos(a), -.55 + d * math.sin(a), .1 + .05 * math.sin(a * 5))
        for o, x, y, z, p in H: a = (z + t * .5) % 1; o.location = (x + .1 * math.sin(t * 3 + p), y, .7 + 2.4 * a); o.rotation_euler = (0, .2 * math.sin(t * 4 + p), t * 2 + p)
        k = ease(t / T); look((mix(.6, 0, k), mix(-3.4, -8.6, k), mix(1.4, 9.6, k)), (0, mix(0, -.3, k), mix(.6, .3, k)), 28, mix(.05, -.05, k))
    return u, 2

def f10(T):   # きついところは、この巣：できばえを見つめる、つかれた背中
    sea(.75); F = Floor(30, 420, (BLUE, 7, 34)); shells(); f = fish(); M = motes(60, ((-5, -13, 0), (5, 4, 6))); light('AREA', (1.5, -14, 3.5), 120, '#ffffff', 2, None, (0, -11, 1.2))
    for d in f['drop']: d.hide_render = False
    def u(t): F.w.default_value = t; f['root'].location = (.0, -11.2, 1.25 + .06 * math.sin(t * 4)); f['root'].rotation_euler = (0, 0, math.pi - .0 + mix(0, 1.9, ease((t - T * .45) / .35))); swim(f, t, 3, .6); eyes(f, 0, -.02, .5); fbrow(f, .03, .45); drift(M, t); k = ease(t / T); look((mix(.9, .25, k), mix(-15.2, -14.0, k), mix(2.5, 1.9, k)), (.05, -11, mix(1.0, 1.2, k)), 27, .04)
    return u, 2

def f11(T):   # 二度と使いません：流れにくずれていく巣
    sea(.6); F = Floor(30, 460, (BLUE, 5, 62)); S = shells(); G = dust(130, 7); r = np.random.default_rng(1); Q = [(o.location.copy(), r.uniform(.5, 1.4), r.uniform(0, .3)) for o in S]; nz_ = noise(F.X * .8 + 9, F.Y * .8, 5)
    def u(t):
        k = t / T; fr = mix(-13, 13, k); w = np.clip((fr - 3.5 - F.X + 4 * nz_) / 4, 0, 1); F.set(1., w); F.w.default_value = t * 4
        for o, (p, s, d) in zip(S, Q): q = max(0, (fr - p.x) / 10 - d); o.location = (p.x + 7 * s * q * q, p.y + q * (s - 1) * 3, p.z + 1.2 * q * s); o.rotation_euler = (q * 5, q * 4, q * 3)
        for o, a, b, c, p, s in G: o.location = (fr - 2.2 + a * 1.8 + 1.2 * p, b * 11, .2 + c * 2.2 * (.4 + abs(math.sin(t * 5 + p * 7)))); o.scale = (.34 * s * p + .08,) * 3
        look((mix(-1, 1, k), -15.5, 15.5), (0, -1.2, 0), 24, mix(-.1, .1, k))
    return u, 1

def f12(T):   # ゼロから：何もない砂の海に、ひとり
    sea(); F = Floor(60, 300, (BLUE, 10, 60), 0.); f = fish(); M = motes(80, ((-8, -8, 0), (8, 10, 8))); G = dust(10, 4)
    def u(t):
        F.w.default_value = t; f['root'].location = (0, 0, .32 + .08 * abs(math.sin(t * 9)) * (t > .7)); f['root'].rotation_euler = (.25 * ease((t - .5) / .2), 0, .5); swim(f, t, 7 if t > .7 else 2, 1 if t > .7 else .3); eyes(f, 0, 0, .55); fbrow(f, .02, .4); drift(M, t)
        for o, a, b, c, p, s in G: z = (t * 1.6 + p) % 1; o.hide_render = t < .75; o.location = (a * .8 * z, b * .8 * z + .1, .05 + c * .6 * z); o.scale = (.08 * s * (1 - z),) * 3
        k = 1 - (1 - min(1, t / T)) ** 2.6; look((mix(.5, 1.5, k), mix(-2.0, -11, k), mix(.6, 3.6, k)), (0, 0, mix(.45, 2.3, k)), 26, mix(.06, -.02, k))
    return u, 2

def f20(T):   # それでもフグは：きりっと顔を上げる
    sea(.55); F = Floor(16, 240, (BLUE, 5, 24), 0.); f = fish(); R_ = light('AREA', (1.6, 1.4, 1.8), 170, '#ffd890', 1, None, (0, 0, .9)); light('AREA', (-1.4, -2.2, 1.4), 46, '#dff4ff', 1, None, (0, 0, .8)); M = motes(50, ((-2, -2, 0), (2, 3, 3)), 2, .02); hb = mat('#e2243c', .6); lathe([(-.03, (.225, .215), 0), (.03, (.243, .232), 0)], hb, f['body'], 36, axis='x').rotation_euler = (0, 0, math.pi / 2); f['body'].children[-1].location = (0, -.27, .0); TL = [tube([(.0, -.02, .24), (x * .14, .16, .3), (x * .2, .34, .24)], .018, hb, f['body']) for x in (1, -1)]
    def u(t): k = ease((t - .12) / .3); f['root'].location = (0, 0, .85 + .03 * math.sin(t * 5)); f['root'].rotation_euler = (mix(.55, -.08, k), 0, mix(.5, .28, k)); swim(f, t, 6); eyes(f, 0, 0, mix(.95, .15, k)); fbrow(f, mix(.0, -.025, k), -.4); drift(M, t); p, l = zoom(t, T, (.1, -1.9, .7), (.2, -1.42, .72), 32, 31); look(p, (0, -.2, .88), l, mix(.1, -.05, k))
    return u, 2

def f13(T):   # 1週間前から準備：カレンダーの7日前から印をつける
    sea(); F = Floor(24, 260, (BLUE, 7, 34), 0.); P = empty(); P.location = (0, .4, 0); P.rotation_euler = (-.1, 0, 0); pp, nk, rd, bl = mat('#fbf8f0', .8), mat('#2a2f42', .7), mat('#e2243c', .45, 0, .3), mat('#1c7fd0', .5, 0, .3); box((0, 0, .95), (1.75, .05, 1.8), pp, P, .02); box((0, -.01, 1.74), (1.75, .06, .28), rd, P, .02); at = lambda i: (-.66 + (i % 7) * .22, 1.42 - (i // 7) * .27)
    for i in range(30): o = txt(str(i + 1), .13, nk, P, .003); o.rotation_euler = (math.pi / 2, 0, 0); o.location = (at(i)[0], -.03, at(i)[1])
    h = heart(.11, rd, P); h.location = (at(25)[0], -.06, at(25)[1]); C = []
    for i in range(18, 25): o = ring(.1, .012, bl, P); o.rotation_euler = (math.pi / 2, 0, 0); o.location = (at(i)[0], -.05, at(i)[1]); C.append(o)
    f = fish(); f['root'].scale = (.62,) * 3; light('AREA', (-1.6, -3, 3), 150, '#ffffff', 1.6, None, (0, 0, 1)); M = motes(40, ((-3, -2, 0), (3, 4, 4))); t0 = .3; dt = (T - .75) / 7
    def u(t):
        F.w.default_value = t; n = (t - t0) / dt; i = min(6, max(0, int(n))); x, z = at(18 + i); x2, z2 = at(18 + min(6, i + 1)); q = ease((max(0, n) % 1 - .4) / .6) if n < 6 else 0; f['root'].location = (mix(x, x2, q) + .06, -.12, mix(z, z2, q) + .22 + .05 * abs(math.sin(math.pi * max(0, n)))); f['root'].rotation_euler = (.35, 0, mix(-.35, .35, ease((n - 6.5) / 1.5)) if n > 6 else -.35); swim(f, t, 8); eyes(f, 0, 0, .8 if n > 7.4 else .1); fbrow(f, -.005, -.15); drift(M, t)
        for j, o in enumerate(C): g = back((n - j) / .5) if n > j else .001; o.scale = (g,) * 3
        k = ease(t / T); look((mix(.7, .12, k), mix(-3.3, -2.35, k), mix(1.35, 1.1, k)), (.05, .3, mix(1.0, .95, k)), 31, mix(.07, -.03, k))
    return u, 2

def girl(pos, yaw): she = human(SKIN2, '#3a1f1a', '#b84a66', True, False, 'cross', '#2a3560'); she['root'].location = pos; she['root'].rotation_euler = (0, 0, yaw); return she
def f14(T):   # 夕方の部屋：ソファでくつろぐ彼を、上からのぞきこむ彼女
    sky('#5a3550', '#1c1228', .7); box((0, 2.4, 1.5), (10, .1, 6), mat('#7a4a58', .9)); box((0, 0, -.02), (10, 10, .04), mat('#3a2430', .8)); so = mat('#2f7f78', .85); box((0, .1, .3), (2.2, .9, .36), so, None, .1); box((0, .5, .72), (2.2, .28, .9), so, None, .12); [box((x * 1.05, .1, .5), (.26, .9, .6), so, None, .1) for x in (1, -1)]; he = human(SKIN, '#1d1512', '#33507f', False, True, 'lap'); he['root'].location = (-.12, .05, .58); ph = box((0, -.42, .3), (.13, .02, .26), mat('#10131c', .3), he['up'], .01); light('AREA', (-.12, -.55, .95), 9, '#a9d0ff', .2, None, (-.12, 0, 1.6)); she = girl((.62, 1.0, .84), -.2); light('AREA', (2.6, -1.8, 2.4), 190, '#ff9a5c', 1.2, None, (0, .2, 1.4)); light('AREA', (-2, -2.4, 2.6), 75, '#b9b0ff', 1, None, (0, 0, 1.3)); smile(he, .07, .03)
    def u(t): she['up'].rotation_euler = (.42 * ease((t - .05) / .35), 0, 0); talk(she, .2 + .45 * abs(math.sin(t * 12)), .85); she['head'].rotation_euler = (.1, 0, -.2); gaze(she, -.012, -.02); brows(she, .01, -.24); he['head'].rotation_euler = (.3 * (1 - ease((t - .5) / .2)), 0, .0); gaze(he, .02 * ease((t - .5) / .15), mix(-.02, .016, ease((t - .5) / .15))); brows(he, .04 * ease((t - .5) / .2), .1); k = ease(t / T); look((mix(-.5, -.1, k), mix(-3.0, -2.55, k), mix(1.5, 1.55, k)), (.14, .2, mix(1.32, 1.45, k)), 32, mix(-.05, .03, k))
    return u, 2

def f15(T):   # 「何の日？」：魚眼で、画面いっぱい
    sky('#7a0f1e', '#2a0410', 1); box((0, 3.5, 2), (30, .1, 40), mat('#a3182c', .9, 0, .25)); she = girl((0, 0, .84), 0); light('AREA', (-.8, -1.8, 2.4), 60, '#ffd6c0', 1, None, (0, 0, 1.85)); light('AREA', (0, 1.6, 2.8), 170, '#ff3040', 1.4, None, (0, 0, 1.8))
    def u(t): talk(she, .55 * abs(math.sin(t * 13)) if t < .6 else 0, .8); she['head'].rotation_euler = (.05, .2 * ease(t / .4), 0); gaze(she, 0, 0); brows(she, 0, -.36); p, l = zoom(t, T, (0, -2.2, 1.95), (.02, -.72, 1.9), 32, 17, .3); look(p, (0, 0, 1.86), l, .14 * ease(t / .4))
    return u, 2

def shop(open_=False):
    """花屋。しまっている夜と、あいている朝"""
    night = not open_
    if night: street('night')
    else: sky('#ffe3cf', '#8fc9ef', 1.0); box((0, 0, -.06), (40, 9, .12), mat('#d9cfc6', .95)); light('SUN', (0, 0, 0), 2.6, '#ffe6c2', .05, None, (.5, .7, -1)); light('AREA', (-1.6, -4, 3), 200, '#fff6ee', 2, None, (0, 1, 1.2))
    Y = 1.9; box((0, Y + .5, 1.9), (5.6, .9, 3.9), mat('#6f8f7a' if night else '#8fbf9a', .85)); box((0, Y + .02, 1.25), (3.0, .1, 2.5), mat('#2a2018' if night else '#fff0cf', .8, 0, 0 if night else .5)); w, p = mat('#f7f2ea', .8), mat('#e8708c', .8)
    for i in range(8): o = box((-1.75 + i * .5, Y - .45, 2.62), (.5, .95, .05), p if i % 2 else w); o.rotation_euler = (.0, 0, 0)
    for i in range(8): ball((-1.75 + i * .5, Y - .92, 2.6), (.25, .03, .16), p if i % 2 else w, None, 16)
    box((0, Y - .02, 3.25), (3.0, .1, .62), mat('#fff8ee', .8), None, .03); n = txt('FLOWERS', .42, mat('#c93f63', .6, 0, .3 if night else 0), None, .02); n.rotation_euler = (math.pi / 2, 0, 0); n.location = (0, Y - .1, 3.25); return Y
def shutter(Y):
    S = empty(); a, b = mat('#a9b0bb', .4, .5), mat('#8a919d', .4, .5); [box((0, Y - .06, .08 + i * .16), (3.0, .06, .15), a if i % 2 else b, S, .02) for i in range(16)]; n = txt('CLOSED', .4, mat('#e2243c', .6, 0, .5), S, .01); n.rotation_euler = (math.pi / 2, 0, 0); n.location = (.68, Y - .11, 2.05); return S
def buckets(Y, r):
    cs = ['#ff5470', '#ff9a3c', '#ffffff', '#ffd23c', '#8d6bff', '#ff8ad0']
    for i, x in enumerate((-1.9, -1.35, 1.35, 1.9)):
        lathe([(0, .17, 0), (.42, .23, 0)], mat('#c9d3da', .3, .6), None, 20, axis='z').location = (x, Y - .7, 0)
        for j in range(14): a = j * 2.4; d = .24 * math.sqrt(j / 14); ball((x + d * math.cos(a), Y - .7 + d * math.sin(a), .62 + .1 * r.random() + .1 * (1 - j / 14)), .085, mat(cs[(i + j % 2) % 6], .7), None, 10)
def racer(): return human(SKIN, '#1d1512', '#33507f', False, 'rig', {x: ((x * .4, .02, .3), (x * .34, -.26, .36)) for x in (1, -1)})
def runs(D, t, f=2.8, lean=.3):
    p = 2 * math.pi * f * t; D['root'].location.z = .84 + .07 * abs(math.cos(p)); D['up'].rotation_euler = (lean, 0, .1 * math.sin(p))
    for s, J, K in zip((0, math.pi), D['hip'], D['knee']): J.rotation_euler = (-.3 - .95 * math.sin(p + s), 0, 0); K.rotation_euler = (.2 + 1.3 * max(0, math.cos(p + s)), 0, 0)
def f16(T):   # 当日：夜の街を全力で走る
    street('night'); he = racer(); talk(he, .85, 1.1); brows(he, .05, .4); L = light('AREA', (0, 0, 2), 70, '#ffc890', 1, None, (0, 0, 1)); L2 = light('SPOT', (0, 0, 2), 500, '#ff7a5a', .3, None, (0, 0, 1), 60)
    for d in he['drop']: d.hide_render = False
    he['root'].rotation_euler = (0, 0, math.pi / 2)
    def u(t):
        x = -7 + 6.2 * t; runs(he, t); he['root'].location.x = x; he['root'].location.y = .2; gaze(he, 0, .01); L.location = (x + 1.5, -2.2, 2.2); L.rotation_euler = (Vector((x, .2, 1.3)) - L.location).to_track_quat('-Z', 'Y').to_euler(); L2.location = (x - 2.5, 1.6, 2.4); L2.rotation_euler = (Vector((x, .2, 1.5)) - L2.location).to_track_quat('-Z', 'Y').to_euler()
        for i, d in enumerate(he['drop']): d.location.z = d['z'] - .16 * ((t * 2 + i * .33) % 1)
        k = ease(t / T); look((x + mix(2.4, 1.7, k), mix(-2.6, -2.0, k), mix(.7, 1.1, k)), (x + .1, .2, 1.25), 25, mix(-.12, .05, k))
    return u, 1

def f17(T):   # 花屋が閉まってから：目の前でシャッターが落ちる
    Y = shop(); S = shutter(Y); he = racer(); he['root'].rotation_euler = (0, 0, math.pi); he['root'].location.x = -.72; light('AREA', (0, Y + .0, 1.0), 60, '#ffd890', 1.4, None, (0, -2, .8)); light('SPOT', (-1.6, -3.4, 3.4), 520, '#ffd2a0', .3, None, (0, Y, 1.6), 70); hit = .32
    def u(t): k = min(1, t / hit); S.location.z = 2.5 * (1 - k * k) + (.05 * abs(math.sin((t - hit) * 40)) * math.exp(-(t - hit) * 9) if t > hit else 0); q = min(1, t / (hit + .1)); runs(he, t, 2.8, mix(.4, -.18, ease((t - .2) / .15))); he['root'].location.y = mix(-2.2, .75, 1 - (1 - q) ** 2); he['head'].rotation_euler = (-.12, 0, .05 * math.sin(t * 50) * (t > hit)); z = ease(t / T); look((mix(-1.3, -.7, z), mix(-4.6, -4.1, z), mix(.55, .8, z)), (0, Y, mix(1.7, 1.75, z)), 22, mix(.08, -.02, z))
    return u, 1

def f18(T):   # 思い出します：ひざをつく彼を、フグが見ている
    Y = shop(); shutter(Y); he = human(SKIN, '#1d1512', '#33507f', False, {x: ((x * .16, -.28, -.2), (x * .18, .1, -.24)) for x in (1, -1)}, {x: ((x * .36, -.14, .3), (x * .16, -.34, .72)) for x in (1, -1)}); he['root'].location = (-.72, .5, .3); he['root'].rotation_euler = (0, 0, .25); talk(he, .7, 1); brows(he, .06, .42); f = fish(); f['root'].scale = (.9,) * 3; light('SPOT', (-1.6, -3.4, 3.4), 560, '#ffd2a0', .3, None, (0, .6, 1.2), 70); light('AREA', (1.2, -2.2, 1.6), 24, '#9fd8ff', .8, None, (.4, .3, 1)); bb = mat('#e6faff', .03, 0, .3); B = [(ball((0, 0, 0), .02 + .012 * (i % 3), bb, None, 10), i / 7) for i in range(7)]
    for d in he['drop']: d.hide_render = False
    def u(t):
        g = back((t - .15) / .35) if t > .15 else 0; f['root'].location = (mix(2.6, .52, g), -.1, .98 + .05 * math.sin(t * 5)); f['root'].rotation_euler = (0, 0, mix(-1.2, -.5, ease((t - .4) / .25))); swim(f, t, 4); eyes(f, -.02 * ease((t - .5) / .1), 0, .5); fbrow(f, .0, .0); he['up'].rotation_euler = (-.1, .05 * math.sin(t * 7), 0); he['head'].rotation_euler = (-.3, 0, .0); gaze(he, .0, .02); p0 = f['root'].location
        for o, q in B: a = (t * .9 + q) % 1; o.location = (p0.x - .3 + .05 * math.sin(a * 9), -.45, 1.05 + .3 * a)
        k = ease(t / T); look((mix(.3, .1, k), mix(-3.4, -2.9, k), mix(.9, 1.05, k)), (.1, .3, mix(1.1, 1.18, k)), 27, .04)
    return u, 2

def f19(T):   # 花屋が閉まる前に：朝の花屋で、花束をわたす。フグもうなずく
    Y = shop(True); r = np.random.default_rng(6); buckets(Y, r); she = girl((.5, .35, .84), -.45); he = human(SKIN, '#1d1512', '#33507f', False, False, {1: ((.32, -.22, .36), (.1, -.4, .24)), -1: ((-.34, -.1, .3), (-.06, -.4, .26))}); he['root'].location = (-.5, .25, .84); he['root'].rotation_euler = (0, 0, .55); smile(she, .08, .045); smile(he, .08, .04); B = empty(he['up']); B.location = (.03, -.44, .38); B.rotation_euler = (-.25, 0, 0); lathe([(-.24, .035, 0), (.1, .16, 0)], mat('#fff6ea', .8), B, 28, axis='z'); cs = ['#ff5470', '#ff9a3c', '#ffffff', '#ffd23c', '#8d6bff']
    for i in range(24): a = i * 2.4; d = .16 * math.sqrt(i / 24); ball((d * math.cos(a), d * math.sin(a), .14 + .07 * (1 - i / 24)), .052, mat(cs[i % 5], .7), B, 14)
    f = fish(); f['root'].scale = (.62,) * 3; rd = mat('#ff3d64', .4, 0, .4); H = [(heart(r.uniform(.05, .11), rd), *r.uniform((-1.2, -.4, 0, 0), (1.2, .9, 1, 6))) for _ in range(14)]
    def u(t):
        k = ease(t / T); he['up'].rotation_euler = (.12 * ease((t - .1) / .3), 0, 0); she['root'].location.z = .84 + .05 * abs(math.sin(t * 8)); blink(she, .9 if .7 < t < 1.25 else 0); gaze(he, .014, 0); brows(he, .03, .1); brows(she, .035, .12); g = back((t - .8) / .35) if t > .8 else 0; f['root'].location = (mix(-2.4, -1.05, g), -.35, 1.8 + .03 * math.sin(t * 5)); f['root'].rotation_euler = (.3 * max(0, math.sin((t - 1.2) * 13)) * (t > 1.2), 0, .55); swim(f, t, 5); eyes(f, 0, 0, .75); fbrow(f, .02, .1)
        for o, x, y, z, p in H: a = (z + t * .55) % 1; o.location = (x + .06 * math.sin(t * 3 + p), y, .4 + 1.75 * a); o.rotation_euler = (0, .2 * math.sin(t * 4 + p), t * 2 + p)
        look((mix(.7, -.05, k), mix(-4.1, -3.4, k), mix(1.2, 1.45, k)), (-.05, .3, mix(1.55, 1.45, k)), 27, mix(.05, -.02, k))
    return u, 2

if __name__ == '__main__': road.main(globals())
