# 人の顔（作り直し）：頭・髪・目・口。D（brain.py の person が返す辞書）の頭の中身を入れかえる
# 形は「dot」（つぶらな目）・「film」（アニメ映画ふうの大きな目）・「soft」（白目を小さくして整えた目）
from lib import *

def _q(z): return max(-1., min(1., z / .315))
def _w(z): q = _q(z); return max(1e-3, (1 - q * q) ** .47 * (1 - .19 * max(0, (-.05 - q) / .95) ** 1.25))
def hw(z): return .292 * _w(z)
def hd(z): return .272 * _w(z) ** .97
def surf(x, z, off=0):
    """顔の表面の点（正面は -y）"""
    w = hw(z); return Vector((x, -hd(z) * math.sqrt(max(0, 1 - min(1, abs(x) / w) ** 2)) - off, z))
def norm(x, z): e = .004; a = surf(x + e, z) - surf(x - e, z); b = surf(x, z + e) - surf(x, z - e); return a.cross(b).normalized()
def skinmat(c): m = mat(c, .5); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Subsurface Weight'].default_value = .12; b.inputs['Subsurface Radius'].default_value = (.06, .025, .015); return m
def skull(m, P, n=56, k=40):
    v = [(hw(z) * math.cos(a), hd(z) * math.sin(a), z) for z in [.315 * math.cos(math.pi * i / k) for i in range(k + 1)] for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    return mesh(v, [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(k) for j in range(n)], m, P)
def blush(x, z, r, c, P, a=.5):
    """ほおの赤み：顔の表面にはりつけて、ふちをぼかす"""
    R, N = 10, 28; v, al, f = [tuple(surf(x, z, .0016))], [1.], []
    for i in range(1, R + 1):
        for j in range(N): t = 2 * math.pi * j / N; v.append(tuple(surf(x + r * i / R * math.cos(t), z + .68 * r * i / R * math.sin(t), .0016))); al.append((1 - (i / R) ** 2) ** 1.5)
    f = [(0, 1 + j, 1 + (j + 1) % N) for j in range(N)] + [(1 + (i - 1) * N + j, 1 + i * N + j, 1 + i * N + (j + 1) % N, 1 + (i - 1) * N + (j + 1) % N) for i in range(1, R) for j in range(N)]
    m = mat(c, .6); o = mesh(v, f, m, P); at = o.data.attributes.new('fa', 'FLOAT', 'POINT'); at.data.foreach_set('value', [q * a for q in al]); T = m.node_tree; n = T.nodes.new('ShaderNodeAttribute'); n.attribute_name = 'fa'; T.links.new(n.outputs['Fac'], T.nodes['Principled BSDF'].inputs['Alpha']); return o
def hair(c, long, P, n=264, k=46):
    """髪：頭のてっぺんから毛先まで、1枚の形。φ は正面が 0"""
    v = []; pt = .28 if long else -.35; B = .036 if long else .030
    def edge(p):
        a = abs(p)
        if long:   # まんなか寄りで分けた前髪と、肩までの髪
            d = abs(p - pt); e = .198 - .145 * min(1, d / .72) ** 1.2 - .012 * abs(math.sin(d * 9)); s = ease((a - .80) / .13); return mix(e, -.43 + .02 * math.cos(p * 9), s)
        d = p - pt; e = .125 + .045 * math.exp(-(d / .16) ** 2) - .035 * abs(math.sin(d * 4.6 + .5)) ** .7; s = ease((a - .92) / .1); u = ease((a - 1.28) / .1); b = ease((a - 1.95) / .75); return mix(mix(mix(e, -.02, s), .06, u), -.19 + .010 * math.cos(p * 14), b)
    H, z0 = .335, .02
    for j in range(n):
        p = -math.pi + 2 * math.pi * j / n; E = edge(p); th = math.acos(min(1, max(-1, (E - z0) / H))) if E > z0 else math.pi / 2 + (z0 - E) / H
        for i in range(k + 3):
            s = min(1, i / k); t = th * s; r = math.sin(min(t, math.pi / 2)); z = z0 + H * math.cos(t) if t < math.pi / 2 else z0 - H * (t - math.pi / 2); g = min(1, t / .9); cl = (math.cos(p * (11 if long else 9) + (0 if long else 1.6 * math.sin(p * 3))) * (.010 if long else .017)) * g
            f = 1 + cl / .3; low = max(0, z0 - z); w, d = .292 + B + .015 * min(1, low / .2) * long - .05 * max(0, (low - .25) / .2) ** 2, .272 + B + .012 * (abs(p) > 1.6); f *= 1 - max(0, s - .9) * (.55 if long else .75)
            if not long: f *= 1 - .10 * max(0, s - .55)
            if i > k: f *= 1 - .055 * (i - k); z += .006 * (i - k)
            if not long and abs(p - pt) < 1.6: z += .016 * math.sin(min(1, t / 1.0) * math.pi) * (1 - abs(p - pt) / 1.6)
            v.append((math.sin(p) * r * w * f, -math.cos(p) * r * d * f + .018, z))
    K = k + 3; m = mat(c, .42); o = mesh(v, [(j * K + i, ((j + 1) % n) * K + i, ((j + 1) % n) * K + i + 1, j * K + i + 1) for j in range(n) for i in range(K - 1)], m, P)
    if long: q = ball((0, .1, -.16), (.29, .19, .27), m, P, 30)
    else: q = ball((0, .06, .02), (.285, .245, .25), m, P, 30)
    return [o, q]
def dome(m, P, n=28, k=12):
    """目の上半分をおおう丸ぶた（まぶた）。x まわりにまわして開け閉めする"""
    v = [(math.sin(b) * math.cos(a), math.sin(b) * math.sin(a), math.cos(b)) for b in np.linspace(1e-3, math.pi / 2, k) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]; return mesh(v, [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(k - 1) for j in range(n)], m, P)

ST = {'dot': dict(ex=.108, ez=-.028, w=None, iris=(.036, .052), nose=.020, my=-.142, br=(.092, .010)),
      'film': dict(ex=.108, ez=-.012, w=(.074, .05, .084), iris=(.050, .050), nose=.027, my=-.165, br=(.122, .012)),
      'soft': dict(ex=.100, ez=-.008, w=(.056, .036, .060), iris=(.039, .039), nose=.026, my=-.158, br=(.102, .012))}
def build(D, style, skin, hairc, long):
    """D['head'] の中身を捨てて、新しい顔を入れる"""
    S = ST[style]; H = D['head']
    for o in list(H.children_recursive): bpy.data.objects.remove(o)
    s = skinmat(skin); k = mat('#17100f', .12); wh = mat('#fbf8f3', .18); gl = mat('#ffffff', .3, 0, 1.6); br = mat(hairc, .7); D.update(style=style, S=S, E=[], brow=[], pup=[], fx={'gx': 0, 'gz': 0, 'lid': 0, 'tilt': 0}, long=long)
    D['top'] = [skull(s, H), *hair(hairc, long, H)]
    for x in (1, -1):
        e = ball((x * .285, .025, -.03), (.034, .052, .066), s, H, 22); ball((x * .305, .008, -.03), (.016, .03, .042), s, H, 14); blush(x * .165, -.098, .066, '#ff6f6a', H, .55 if long else .3)
    n = S['nose']; ball(tuple(surf(0, -.072, -.008)), (n, n * .95, n * .85), s, H, 20)
    for x in (1, -1):
        A = empty(H); p = surf(x * S['ex'], S['ez']); nn = norm(x * S['ex'], S['ez']); A.location = p; A.rotation_euler = (0, 0, math.atan2(nn.x, -nn.y)); e = {'root': A, 'x': x}; I = empty(A); e['iris'] = I; ix, iz = S['iris']
        if S['w']:
            W = S['w']; c = W[1] * .55; e['c'] = c; ball((0, c, 0), W, wh, A, 32); ir = mat('#6b3f24' if style == 'film' else '#2a1a14', .15); ball((0, 0, 0), (ix, .006, iz), ir, I, 28)
            if style == 'film': ball((0, -.0035, 0), (ix * .56, .005, iz * .56), k, I, 24)
            ball((-.32 * ix, -.007, .36 * iz), (ix * .25, .004, iz * .25), gl, I, 14); ball((.34 * ix, -.007, -.34 * iz), (ix * .12, .004, iz * .12), gl, I, 12); G = empty(A); G.location = (0, c, 0); G.scale = tuple(q * 1.06 for q in W); L = empty(G); dome(s, L); q = [(math.cos(a), -math.sin(a), 0) for a in np.linspace(.0, math.pi, 13)]; tube(q, .115 if long else .08, k, L); e['lid'] = L   # つぶれた丸のまま回すと白目が出るので、まん丸のまぶたを外側でつぶす
            if long: tube([(x * .84, -.55, .0), (x * 1.04, -.35, .10), (x * 1.24, -.1, .32)], .09, k, L)
        else:
            e['c'] = 0; ball((0, 0, 0), (ix, .016, iz), k, I, 28); ball((-.3 * ix, -.0125, .42 * iz), (ix * .3, .006, iz * .24), gl, I, 14); ball((.3 * ix, -.0125, -.36 * iz), (ix * .15, .005, iz * .12), gl, I, 12); e['arc'] = tube([(q * .046, -.010, -.004 + .024 * (1 - q * q)) for q in (-1, -.5, 0, .5, 1)], .0075, k, A); e['arc'].hide_render = True
            if long: tube([(x * ix * .72, -.012, iz * .66), (x * ix * 1.2, -.008, iz * .86), (x * ix * 1.7, .004, iz * 1.0)], .0065, k, I)
        D['E'].append(e); D['pup'].append(I.children[0]); bz, bw = S['br']; J = empty(H); J.location = surf(x * S['ex'], S['ez'] + bz, .004); J.rotation_euler = (0, 0, A.rotation_euler[2]); tube([(q * .056, -.003 + .009 * q * q, .013 * (1 - q * q)) for q in (-1, -.5, 0, .5, 1)], bw * (.8 if long else 1.15), br, J); J['z'] = J.location.z; D['brow'].append(J)
    dk, tg = mat('#4a1218', .6), mat('#e8737a', .5); mz = S['my']; M = empty(H); M.location = surf(0, mz); D['M'] = M; D['mouth'] = ball((0, 0, 0), (.04, .012, .01), dk, M, 30); D['tongue'] = ball((0, 0, 0), (.03, .01, .02), tg, M, 22); D['tongue'].hide_render = True
    ln = mat('#6e2027' if long else '#5a2420', .6); D['line'] = {q: tube([(a * w, surf(a * w, mz - d * (1 - a * a), .002).y - surf(0, mz).y, -d * (1 - a * a)) for a in (-1, -.6, -.2, .2, .6, 1)], .0085, ln, M) for q, w, d in (('smile', .062, .034), ('flat', .034, .0), ('sad', .042, -.018))}; dm = mat('#a9d8ff', .05); D['drop'] = []
    for x, z in ((.19, .06), (-.205, .02), (.215, -.09)): q = ball(tuple(surf(x, z, .006)), (.014, .012, .024), dm, H, 16); q['z'] = z; q.hide_render = True; D['drop'].append(q)
    gaze(D, 0, 0); blink(D, 0); mouth(D, 'smile'); return D
def split(D, cut, L):
    """頭を高さ cut で切って、上の半分を L（ふた）に移す。切り口は暗い板でふさぐ"""
    import bmesh
    for o in D['top']:
        for up in (1, 0):
            q = o if not up else o.copy()
            if up: q.data = o.data.copy(); bpy.context.scene.collection.objects.link(q); q.parent = L; q.location = o.location - L.location
            b = bmesh.new(); b.from_mesh(q.data); z = (cut - o.location.z) / o.scale.z; b.normal_update(); bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1), clear_inner=bool(up), clear_outer=not up); b.to_mesh(q.data); b.free()
def gaze(D, x, z):
    S = D['S']
    for e in D['E']:
        if S['w']: W = S['w']; a, b = max(-.5, min(.5, x / W[0] * 1.5 - e['x'] * .24)), max(-.5, min(.5, z / W[2] * 1.5)); y = -math.sqrt(max(.05, 1 - a * a - b * b)); e['iris'].location = (a * W[0], e['c'] + y * W[1] - .001, b * W[2]); e['iris'].rotation_euler = (-b * .7, 0, a * .9)
        else: e['iris'].location = (x * .9, 0, z * .9)
def blink(D, k, ang=0):
    """まぶた：0＝開く、1＝閉じる。ang は怒り（＋）・困り（−）のかたむき"""
    for e in D['E']:
        if 'lid' in e: e['lid'].rotation_euler = (mix(-.62 if D['long'] else -.60, .55, k), e['x'] * ang * .5, 0); pass
        else:
            for o in e['iris'].children: o.hide_render = k > .5
            e['arc'].hide_render = k <= .5; e['iris'].scale = (1, 1, 1 - .9 * min(1, k * 1.6))
def brows(D, up, tilt=0):
    for x, b in zip((1, -1), D['brow']): b.location.z = b['z'] + up; b.rotation_euler[1] = x * tilt * .9
def mouth(D, kind, o=0, w=1.):
    """kind：smile・flat・sad は線。open は開いた口（o＝開きぐあい）"""
    for q, l in D['line'].items(): l.hide_render = q != kind
    m, t = D['mouth'], D['tongue']; m.hide_render = kind != 'open'; t.hide_render = kind != 'open' or o < .3; m.scale = (.048 * w, .014, .008 + .056 * o); t.scale = (.033 * w, .010, .024 * o); t.location = (0, -.0065, -.036 * o)
