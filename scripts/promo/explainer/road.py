# 交通量調査の動画（日本語）の3D。せりふの一言ごとに1カット、言葉をそのまま大げさな絵にする（s01〜s20）
# 使い方：road.py <書き出すフォルダ> <plan.json> <s01,s02… か all> [コマ番号,…（見本）]。長さと時刻は voice.py の plan.json に合わせる
import json, face
from lib import *
from brain import person, gaze, brows, talk, SKIN, SKIN2

def limb(a, b, r, m, parent, r2=None):
    """a から b へのまっすぐな手足（両はしは丸い）"""
    a, b = Vector(a), Vector(b); o = lathe([(0, r, 0), ((b - a).length, r2 or r, 0)], m, parent, 16, axis='z'); o.location = a; o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler(); ball(a, r, m, parent, 16); ball(b, r2 or r, m, parent, 16)

FACE, HAIR = os.environ.get('FACE', 'dot'), {'#1d1512': '#2a1c17', '#3a1f1a': '#5a3226'}   # 顔の形（face.py の ST）
def human(skin, hair, shirt, long=False, sit=False, arms='down', pants='#2a2f42'):
    """体つきの人。腰が原点、正面は -y。up をまわすとおじぎになる"""
    D = person(skin, hair, shirt, long); R = empty(); U = empty(R); s, c, p, sh = mat(skin, .55), mat(shirt, .8), mat(pants, .85), mat('#e8e6e0', .5)
    for o in list(D['root'].children):
        if o.type == 'MESH': bpy.data.objects.remove(o)
    for o in list(D['head'].children):   # ほおの丸は、近くで見るとふくらんで見えるので外す
        if long and abs(abs(o.location.x) - .165) < .001: bpy.data.objects.remove(o)
    D['head'].parent = U; D['head'].location = (0, 0, 1.03)
    if FACE: face.build(D, FACE, skin, HAIR.get(hair, hair), long)
    D.update(root=R, up=U)
    lathe([(-.04, (.2, .16), 0), (.05, (.25, .185), 0), (.35, (.27, .19), 0), (.55, (.29, .185), 0), (.66, (.2, .15), 0), (.72, (.09, .09), 0)], c, U, 36, axis='z'); lathe([(.66, .085, 0), (.95, .085, 0)], s, U, 20, axis='z')
    for x in (1, -1):
        if isinstance(sit, dict): k, f = sit[x]; limb((x * .11, 0, .02), k, .1, p, R, .08); limb(k, f, .08, p, R, .065); d = (Vector(f) - Vector(k)).normalized(); ball(Vector(f) + d * .05, (.08, .09, .1), sh, R, 20)
        elif sit == 'rig':   # 走る足：もも（hip）とひざ（knee）で曲げる
            J = empty(R); J.location = (x * .11, 0, .02); limb((0, 0, 0), (0, 0, -.37), .1, p, J, .08); K = empty(J); K.location = (0, 0, -.37); limb((0, 0, 0), (0, 0, -.37), .08, p, K, .065); ball((0, -.06, -.43), (.075, .15, .06), sh, K, 20); D.setdefault('hip', []).append(J); D.setdefault('knee', []).append(K)
        elif sit: limb((x * .12, 0, .04), (x * .16, -.46, .06), .1, p, R, .08); limb((x * .16, -.46, .06), (x * .17, -.42, -.36), .08, p, R, .065); ball((x * .17, -.49, -.42), (.075, .15, .06), sh, R, 20)
        else: limb((x * .11, 0, .02), (x * .13, 0, -.72), .1, p, R, .07); ball((x * .13, -.06, -.78), (.075, .15, .06), sh, R, 20)
        S = (x * .27, 0, .56)
        if isinstance(arms, dict): e, h = arms[x]
        elif arms == 'lap': e, h = (x * .36, -.12, .28), (x * .13, -.36, .24)
        elif arms == 'cross': e, h = (x * .35, -.1, .27), (-x * .12, -.24, .34 + x * .04)
        else: e, h = (x * .34, .02, .28), (x * .3, -.06, .0)
        limb(S, e, .072, c, U, .062); limb(e, h, .06, c, U, .05); ball(h, (.055, .06, .055), s, U, 16)
    return D

def worker(board=True):
    D = human(SKIN, '#1d1512', '#33507f', False, True, 'lap'); U, R = D['up'], D['root']; v, y = mat('#f0641e', .7), mat('#e9f25a', .5, 0, .25); m, d, g = mat('#c9cfdb', .25, .8), mat('#10131c', .5), mat('#8d94a5', .35, .7)
    lathe([(.04, (.262, .197), 0), (.35, (.283, .203), 0), (.55, (.3, .197), 0), (.645, (.215, .163), 0)], v, U, 36, axis='z')
    for z, a, b in ((.2, .279, .209), (.42, .297, .212)): lathe([(z, (a, b), 0), (z + .06, (a + .004, b + .001), 0)], y, U, 36, axis='z')
    # 数える板：ボタンつきの数取り器が4つ
    D['btn'] = []; B = empty(U) if board else None
    if board:
        B.location = (0, -.4, .19); B.rotation_euler = (.35, 0, 0); box((0, 0, 0), (.42, .26, .03), mat('#d8d2c2', .6), B, .01)
        for i in range(4): x = -.135 + i * .09; q = lathe([(.015, .034, 0), (.06, .034, 0)], m, B, 20, axis='z'); q.location = (x, .03, 0); box((x, .008, .052), (.05, .012, .024), d, B); k = lathe([(.06, .012, 0), (.085, .014, 0)], g, B, 12, axis='z'); k.location = (x, .05, 0); D['btn'].append(k)
    # 折りたたみのいす
    for x in (.24, -.24): tube([(x, .22, -.46), (x, -.18, .0)], .016, g, R); tube([(x, -.22, -.46), (x, .2, .0), (x, .27, .55)], .016, g, R)
    box((0, 0, -.06), (.5, .44, .035), d, R, .01); box((0, .27, .42), (.5, .03, .24), d, R, .01)
    R.location = (0, 0, .48); return D

def car(c, kind=0):
    P = empty(); b = mat(c, .25); d = mat('#0b0e16', .1); k = mat('#101218', .7); L = 3.9 if not kind else 4.6
    box((0, 0, .62), (L, 1.65, .62), b, P, .18)
    if kind == 0: box((-.15, 0, 1.12), (2.1, 1.45, .62), d, P, .22); box((-.15, 0, 1.42), (1.6, 1.3, .06), b, P, .03)
    elif kind == 1: box((-.45, 0, 1.25), (3.4, 1.55, .9), b, P, .12); box((-.4, 0, 1.36), (3.0, 1.59, .42), d, P, .08)
    else: box((-.85, 0, 1.5), (2.8, 1.75, 1.6), mat('#e4e6ea', .5), P, .05); box((1.35, 0, 1.25), (1.3, 1.6, .9), b, P, .14); box((1.6, 0, 1.45), (.9, 1.64, .4), d, P, .06)
    for x in (L * .31, -L * .31):
        for y in (.78, -.78): q = lathe([(-.1, .33, 0), (.1, .33, 0)], k, P, 24); q.rotation_euler = (0, 0, math.pi / 2); q.location = (x, y, .33)
    for y in (.55, -.55): ball((L / 2, y, .7), (.05, .17, .1), mat('#fff3d0', .5, 0, 30), P, 12); ball((-L / 2, y, .75), (.05, .16, .08), mat('#ff2a2a', .5, 0, 10), P, 12)
    return P

def street(mode='day', snow=False):
    """人は (0,0) で -y（道）を向く。うしろ（+y）は建物、道の向こうも建物"""
    S = {'day': ('#bcd3e6', '#5f97cf', 1.0), 'hot': ('#ffe9b8', '#f3b45a', 1.25), 'snow': ('#c3cede', '#8899b3', .85), 'night': ('#1b2547', '#060a1a', .8)}[mode]; night = mode == 'night'; sky(*S); fog = (S[0], 22, 95)
    pv = mat('#e9eef6' if snow else '#8f8b85', .95, fog=fog); box((0, 1.4, -.06), (90, 5.6, .12), pv); box((0, -1.42, -.03), (90, .16, .2), mat('#b9b6ae' if not snow else '#eef2f8', .9))
    box((0, -5.2, -.17), (120, 7.4, .1), mat('#3a3d46' if not snow else '#7d8594', .85, fog=fog)); box((0, -11.4, -.06), (90, 5, .12), pv)
    for x in range(-40, 42, 4): box((x, -5.2, -.115), (2, .13, .01), mat('#f2f2ee', .7))
    r = np.random.default_rng(4); W = mat('#ffd894', .5, 0, 3.2 if night else 0) if night else mat('#4a6480', .15); W2 = mat('#1a2238', .3) if night else W; cs = ['#a9a194', '#8b98a8', '#b58d74', '#7f8a80', '#9d8f9f', '#c2b59a']
    for side, y0 in ((1, 6.6), (-1, -16.6)):
        for i, x in enumerate(range(-27, 30, 6)):
            h = r.uniform(5.5, 13); w = 5.4; box((x, y0 + side * 2, h / 2), (w, 4, h), mat(cs[(i + (side < 0) * 3) % 6], .9, fog=fog)); f = y0 - side * .02
            for zz in range(int((h - 1.5) / 1.6)):
                for q in range(3): box((x - 1.6 + q * 1.6, f, 2.0 + zz * 1.6), (.95, .06, .9), W if r.random() < (.5 if night else 1) else W2)
            if side > 0: box((x, f - .35, 1.45), (4.6, .7, .1), mat(['#d0554a', '#3f7f6f', '#d9a441'][i % 3], .8))
    for x in (-5.2, 6.4): lathe([(0, .09, 0), (2.2, .06, 0)], mat('#5a4030', .9), None, 12, axis='z').location = (x, 2.6, 0); lf = mat('#eef3fa' if snow else '#4f8a4a' if not night else '#24452c', .9); [ball((x + a, 2.6 + b, 2.7 + c), rr, lf, None, 20) for a, b, c, rr in ((0, 0, 0, .85), (.5, .2, .45, .6), (-.45, -.1, .5, .6), (.05, 0, .85, .55))]
    tube([(2.6, -1.0, 0), (2.6, -1.0, 4.4), (2.6, -1.7, 4.8), (2.6, -2.4, 4.8)], .06, mat('#59616e', .5, .4)); 
    if night: box((2.6, -2.2, 4.72), (.3, .7, .06), mat('#fff0cc', .5, 0, 25)); light('SPOT', (1.4, -1.6, 4.6), 620, '#ffdca8', .25, None, (0, 0, .5), 95); light('AREA', (-3, -3, 3.5), 60, '#7f9cff', 3, None, (0, 0, 1)); light('AREA', (0, 5, 3), 130, '#ffb070', 5, None, (0, 0, 1))
    elif mode == 'snow': light('SUN', (0, 0, 0), 1.6, '#dfe8ff', .5, None, (.3, .3, -1)); light('AREA', (-1.2, -3.0, 2.0), 110, '#e6eeff', 2.4, None, (0, 0, 1.2))
    else: light('SUN', (0, 0, 0), 4.6 if mode == 'hot' else 3.4, '#ffe0a8' if mode == 'hot' else '#fff2dc', .03, None, (.55, .42, -1)); light('AREA', (-1.6, -3.0, 2.0), 170, '#eef3ff', 2.4, None, (0, 0, 1.2))

def blink(D, k):
    """まぶた：0＝開く、1＝閉じる"""
    if 'style' in D: D['shut'] = k; return face.blink(D, k, D.get('ang', 0))
    for l in D['lid']: l.hide_render = k < .03; l.rotation_euler = (mix(-1.1, .35, k), 0, 0); l.scale = (.067, .05, .066)


def txt(s, size, m, parent=None, ex=.02):
    c = bpy.data.curves.new('x', 'FONT'); c.body = s; c.size = size; c.extrude = ex; c.align_x = c.align_y = 'CENTER'; c.materials.append(m); o = bpy.data.objects.new('x', c); bpy.context.scene.collection.objects.link(o); o.parent = parent; return o
def ring(r, w, m, parent=None): o = tube([(r * math.cos(a), r * math.sin(a), 0) for a in np.linspace(0, 2 * math.pi, 26)], w, m, parent); return o
def heart(r, m, parent=None):
    a = np.linspace(0, 2 * math.pi, 40, endpoint=False); xy = [(16 * math.sin(q) ** 3 * r / 16, (13 * math.cos(q) - 5 * math.cos(2 * q) - 2 * math.cos(3 * q) - math.cos(4 * q)) * r / 16) for q in a]
    v = [(x * k, d, y * k) for d, k in ((-.3 * r, .6), (-.16 * r, .95), (.16 * r, .95), (.3 * r, .6)) for x, y in xy]; n = 40; f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(3 * n, 4 * n))]; return mesh(v, f, m, parent)
def alpha(c, a, rough=.05): m = mat(c, rough); m.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = a; return m
def smile(D, w=.07, d=.035):
    if 'style' in D: return face.mouth(D, 'smile')
    for k in ('mouth', 'lip'): D[k].hide_render = True
    tube([(x * w, -.262 - .02 * (1 - x * x), -.15 - d * (1 - x * x)) for x in (-1, -.5, 0, .5, 1)], .011, mat('#5a1f24', .6), D['head'])
def show(D, on, keep=[]):
    for o in D['root'].children_recursive: o.hide_render = not on or o in keep
def girl(pos, yaw): she = human(SKIN2, '#3a1f1a', '#b84a66', True, False, 'cross', '#d9cfc4'); she['root'].location = pos; she['root'].rotation_euler = (0, 0, yaw); return she
def guy(pos, yaw): he = human(SKIN, '#1d1512', '#33507f'); he['root'].location = pos; he['root'].rotation_euler = (0, 0, yaw); return he
def zoom(t, T, a, b, la, lb, p=1.0): k = 1 - (1 - min(1, t / (T * p))) ** 3; return vmix(a, b, k), mix(la, lb, k)   # はじめに速く、あとはゆっくり寄る

def s01(T):   # 足もとの低いカメラの前をトラックが横切って、うしろから座っている人が出る
    street('day'); D = worker(); a, b = car('#c8453a', 2), car('#e2b23c', 0); gaze(D, 0, 0)
    def u(t):
        a.location = (-3.4 + t * 21, -3.0, -.12); b.location = (9 - (t - .35) * 17, -7.3, -.12); b.rotation_euler = (0, 0, math.pi); D['head'].rotation_euler = (.04, 0, max(-.6, min(.6, (t - .25) * 1.4))); brows(D, .02, 0)
        for i, q in enumerate(D['btn']): q.location.z = -.016 * (i == 1 and .3 < t < .42 or i == 2 and .75 < t < .87)
        p, l = zoom(t, T, (-.9, -5.6, .3), (-.35, -2.5, .75), 24, 27); look(p, (0, 0, 1.02), l, .05)
    return u, 1

def s02(T):   # 下から見上げる顔に、お札がふる
    street('day'); D = worker(); br, bl = mat('#cdbb8f', .7), mat('#8a6f45', .8); r = np.random.default_rng(5); F = []; talk(D, .75, 1.1); brows(D, .05, .1)
    for i in range(46): P = empty(); box((0, 0, 0), (.34, .16, .004), br, P); box((0, 0, 0), (.3, .12, .006), bl, P); box((0, 0, 0), (.27, .09, .008), br, P); q = lathe([(-.005, .035, 0), (.005, .035, 0)], bl, P, 20, axis='z'); F.append((P, r.uniform(-1.1, 1.1), r.uniform(-1.05, .9), r.uniform(.6, 4.2), r.uniform(0, 6, 3)))
    def u(t):
        for P, x, y, z, a in F: P.location = (x + .12 * math.sin(t * 4 + a[0]), y, z - t * 1.9 + .5); P.rotation_euler = (a[0] + t * 5, a[1] + t * 3, a[2] + t * 2)
        D['head'].rotation_euler = (-.32, 0, .12 * math.sin(t * 5)); gaze(D, 0, .02); p, l = zoom(t, T, (.7, -2.1, .55), (.28, -1.35, .72), 22, 25); look(p, (0, .05, 1.45), l, -.08)
    return u, 1

def s03(T):   # 仕事の紹介：横からまわりこんで正面へ
    street('day'); D = worker(); c = car('#3f6fae', 0)
    def u(t):
        k = 1 - (1 - min(1, t / .55)) ** 3; c.location = (-14 + t * 15, -7, -.12); gaze(D, .01, 0); D['head'].rotation_euler = (.05, 0, .12 * math.sin(t * 3)); brows(D, .015, 0)
        for i, q in enumerate(D['btn']): q.location.z = -.014 * (math.sin(t * 16 + i * 2) > .5)
        look((mix(3.4, .75, k), mix(-1.2, -2.35, k) + .15 * t, mix(1.0, 1.25, k)), (0, 0, 1.0), 33, 0, (2.4, 2))
    return u, 2

def s04(T):   # 真上から。通った車に番号がつく
    street('day'); w = mat('#ffd000', .5, 0, 1.2); D = worker(); C = []; cs = ['#c8453a', '#3f6fae', '#e9e7e1', '#e2b23c', '#4c9a72', '#5b6375', '#d9743c', '#7c5aa6']
    for i in range(8): lane = i % 2; P = car(cs[i], (0, 1, 0, 2)[i % 4]); R = ring(1.75, .09, w); N = txt(str(i + 1), 1.7, w, None, .06); C.append((P, R, N, lane, -9 + (i // 2) * 5.2 + lane * 2.3))
    def u(t):
        for i, (P, R, N, l, x0) in enumerate(C):
            s = 1 if l == 0 else -1; x = s * (x0 + t * 6.5); y = -3.5 if l == 0 else -7.0; P.location = (x, y, -.12); P.rotation_euler = (0, 0, 0 if s > 0 else math.pi); k = ease((t - .1 - i * .09) / .12); R.location = (x, y, 1.9); N.location = (x, y - 1.75 if l else y + 1.55, .4); R.scale = (k * 1.45, k * .85, 1); N.scale = (k, k, k); N.rotation_euler = (0, 0, .25 - .25 * t)
        look((mix(1.6, .4, t / T), -4.6, mix(19, 15.5, ease(t / T))), (mix(1.6, .4, t / T), -4.4, 0), 30, .25 - .25 * t)
    return u, 1

def s05(T):   # 親指のどアップ：数取り器を押すだけ
    street('day'); ch, dk, sk = mat('#d3d8e2', .18, .9), mat('#0d1018', .4), mat(SKIN, .5); B = empty(); B.location = (0, 0, 1.2); lathe([(-.09, .3, 0), (-.07, .33, 0), (.07, .33, 0), (.09, .3, 0)], ch, B, 48, axis='z').rotation_euler = (math.pi / 2, 0, 0); box((0, -.1, .02), (.46, .03, .17), dk, B, .02); wh = mat('#f7f3e8', .6, 0, .7); N = [txt('0', .15, wh, B, .002) for _ in range(4)]
    for i, o in enumerate(N): o.rotation_euler = (math.pi / 2, 0, 0); o.location = (-.165 + i * .11, -.12, .02)
    for i in range(3): box((-.11 + i * .11, -.118, .02), (.006, .01, .16), ch, B)
    K = empty(B); lathe([(.3, .035, 0), (.44, .035, 0), (.45, .06, 0), (.49, .06, 0)], ch, K, 24, axis='z'); F = empty(B); limb((.02, 0, .56), (.42, .12, .74), .085, sk, F, .1); limb((.42, .12, .74), (.62, .25, .35), .1, sk, F, .12); q = ball((-.045, -.045, .585), (.05, .045, .055), mat('#f0c3a8', .3), F, 20)
    for i in range(3): limb((.36, .1 + .0 * i, .12 - i * .17), (.12, .17, .1 - i * .17), .085, sk, B, .08)
    c = [car(k, 0) for k in ('#c8453a', '#3f6fae')]; light('AREA', (-.8, -1.4, 2.2), 30, '#ffffff', .8, None, (0, 0, 1.2))
    def u(t):
        k = max(0, math.sin(t * 2 * math.pi / .34)) ** .6; n = 27 + int((t + .255) / .34); K.location.z = -.07 * k; F.location.z = -.07 * k
        for o, d in zip(N, f'{n:04d}'): o.data.body = d
        for i, o in enumerate(c): o.location = (-7 + t * 16 - i * 9, 4.4, 0)
        look((mix(.35, .1, t / T), mix(-1.75, -1.35, ease(t / T)), 1.5), (.06, 0, 1.36), 38, mix(-.1, .06, t / T), (1.45, 1.4))
    return u, 1

def s06(T):   # 休憩：いすをかたむけて、缶コーヒー
    street('day'); D = worker(False); U = D['up']; q = lathe([(0, .045, 0), (.01, .05, 0), (.16, .05, 0), (.17, .042, 0)], mat('#b5482f', .25, .5), U, 28, axis='z'); q.location = (0, -.4, .22); st = alpha('#ffffff', .35, 1); S = [ball((0, 0, 0), .05, st, None, 16) for _ in range(7)]; smile(D); D2 = worker(); D2['root'].location = (-1.5, -.5, .48); D2['root'].rotation_euler = (0, 0, .1)
    def u(t):
        D['root'].rotation_euler = (-.33 - .05 * math.sin(t * 3), 0, .3); D['root'].location = (0, .1, .6); D['head'].rotation_euler = (-.06, 0, .05 * math.sin(t * 3)); blink(D, 1); brows(D, .03, .1)
        for i, o in enumerate(S): a = (t * .8 + i / 7) % 1; o.location = (.12 + .05 * math.sin(a * 7 + i), -.42 - .03 * a, 1.05 + a * .75); o.scale = [.02 + .06 * a] * 3
        for i, b in enumerate(D2['btn']): b.location.z = -.014 * (math.sin(t * 18 + i * 2) > .4)
        k = ease(t / T); look((mix(1.9, 1.15, k), mix(-2.3, -2.35, k), mix(.8, 1.15, k)), (-.12, 0, 1.15), 33, .06, (2.6, 2.2))
    return u, 2

def s07(T):   # 暑い：巨大な太陽がせまって、人がとける
    street('hot'); D = worker(); su = ball((0, 0, 0), 2.3, mat('#ff4a08', .9, 0, 1.5), None, 40); light('POINT', (.9, 1.8, 2.8), 260, '#ff7a30', .5); light('AREA', (-.8, -2, 1.2), 60, '#ffb070', 1, None, (0, 0, 1.3))
    for d in D['drop']: d.hide_render = False
    dm = mat('#a9d8ff', .05); r = np.random.default_rng(1); F = [(ball((0, 0, 0), (.014, .013, .022), dm, None, 14), *(lambda v: (math.copysign(.5 + abs(v[0]), v[0]), v[1], v[2]))(r.uniform((-.7, .4, 0), (.7, 1.7, 1)))) for _ in range(12)]
    def u(t):
        k = ease((t - .15) / (T - .1)); su.location = (mix(1.6, .75, k), mix(9, 3.6, k), mix(6, 3.0, k)); D['root'].scale = (1 + .28 * k, 1 + .2 * k, 1 - .42 * k); D['up'].rotation_euler = (.18 * k, .16 * k, 0); D['head'].rotation_euler = (-.1 + .1 * k, .3 * k, 0); D['head'].scale = (1 + .12 * k, 1, 1 + .15 * k); gaze(D, 0, .015); brows(D, .01, .35); talk(D, .35 + .4 * k, .9); blink(D, .4)
        for i, d in enumerate(D['drop']): d.location.z = d['z'] - .16 * ((t * 1.6 + i * .33) % 1)
        for o, vx, vz, p in F: a = (t * 1.5 + p) % 1; o.location = (vx * a, -.35 - .5 * a, 1.35 - .5 * k + vz * a - 2.2 * a * a)
        look((mix(-.7, -.25, k), mix(-2.0, -1.65, k), mix(.95, .72, k)), (.1, 0, mix(1.35, .98, k)), 26, .16)
    return u, 1

def s08(T):   # 寒い：氷づけ
    street('snow', True); D = worker(); bl = mat('#8fb4d9', .4); w = mat('#ffffff', .9, 0, .4)
    for o in D['head'].children_recursive:
        if o.type == 'MESH' and abs(o.scale[0] - .27) < .001: o.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = rgb('#86a9cf')
    ball((0, 0, .33), (.25, .25, .1), w, D['head'], 24); r = np.random.default_rng(3); F = [(ball((0, 0, 0), .012, w, None, 8), *r.uniform((-1.3, -1.3, 0), (1.3, 1.2, 3))) for _ in range(200)]; ic = mat('#dff1ff', .08)
    for x, z, l in ((-.16, .2, .13), (-.06, .17, .18), (.07, .18, .12), (.17, .2, .16)): q = lathe([(0, .022, 0), (-l, .001, 0)], ic, D['head'], 12, axis='z'); q.location = (x, -.29, z)
    q = lathe([(0, .02, 0), (-.14, .001, 0)], ic, D['head'], 12, axis='z'); q.location = (0, -.31, -.08); I = box((0, -.08, .92), (1.05, 1.15, 1.8), alpha('#a8d8ff', .2, .03), None, .09)
    def u(t):
        sh = .012 * math.sin(t * 80) * (t > .12); D['up'].location = (sh, 0, 0); gaze(D, sh, 0); brows(D, .04, .35); talk(D, .1 + .08 * abs(math.sin(t * 38)), 1.1); blink(D, 0); g = back(t / .16); I.scale = (g, g, g)
        for o, x, y, z in F: o.location = ((x + t * 2.6 + 1.3) % 2.6 - 1.3, y, (z - t * 1.6) % 3)
        k = ease(t / T); look((mix(.9, .55, k), mix(-2.7, -2.3, k), 1.35), (0, 0, 1.05), 29, -.1)
    return u, 1
back = lambda x: 1 + 2.2 * (min(1, max(0, x)) - 1) ** 3 + 1.2 * (min(1, max(0, x)) - 1) ** 2

def s09(T):   # 眠い：本人の目から見た夜の道（まぶたは画面の側で重ねる）
    street('night'); D = worker(); D['head'].scale = (.001,) * 3; P = car('#c8453a', 0); Q = car('#e9e7e1', 1); light('AREA', (0, -.5, 2.2), 16, '#ffd8a8', .8, None, (0, -1, .6)); light('AREA', (0, -3, 4.5), 220, '#ffcf98', 3, None, (0, -5, 0))
    for q in (P, Q): [ball((2.25, y, .7), (.1, .24, .2), mat('#fff6df', .5, 0, 12), q, 16) for y in (.55, -.55)]
    def u(t):
        k = t / T; P.location = (mix(-3.2, -.2, k), mix(-9.5, -4.2, k), -.12); P.rotation_euler = (0, 0, mix(.75, 1.25, k)); Q.location = (mix(6, -7, k), -7.2, -.12); Q.rotation_euler = (0, 0, math.pi); d = ease((t - .2) / (T - .3))
        look((.05 * math.sin(t * 2), -.05, 1.55 - .12 * d), (.14 * math.sin(t * 3), -3, mix(.55, -.75, d) + .1 * math.sin(t * 7)), 19, .16 * d, (mix(3.4, 1.0, d), 1.6))
    return u, 2

def s10(T):   # うとうと：横顔と、ふくらむ鼻ちょうちん
    street('night'); D = worker(); bb = ball((0, 0, 0), 1, alpha('#bfe2ff', .3, .02), D['head'], 32); hl = light('SPOT', (-6, -3, .8), 0, '#fff0d0', .1, None, (0, 0, 1), 60); light('AREA', (-1.6, -1.6, 1.6), 24, '#ffd0a0', .8, None, (0, 0, 1.4))
    def u(t):
        n = .30 + .14 * math.sin(t * 5); D['head'].rotation_euler = (n, 0, 0); blink(D, 1); talk(D, .3, .8); brows(D, .02, .12); g = .05 + .12 * (.5 - .5 * math.cos(t * 6)) + .05 * t; bb.scale = (g, g, g); bb.location = (-.02, -.31 - g * .8, -.075 - g * .3)
        x = -7 + 14 * ((t / 1.0 + .2) % 1); hl.location = (x, -3.2, .8); hl.data.energy = 900 * (1 - abs(x) / 7); hl.rotation_euler = (Vector((0, 0, 1.2)) - hl.location).to_track_quat('-Z', 'Y').to_euler()
        k = ease(t / T); look((mix(-2.0, -1.55, k), mix(-1.2, -1.3, k), 1.3), (0, -.2, 1.4), 36, .06, (1.7, 2.2))
    return u, 2

def s11(T):   # 頭のふたがあいて、数えた車があふれる
    sky('#3a2a78', '#120c38', 1.0); box((0, 3, 0), (30, .1, 30), mat('#4a37a0', .95)); D = worker(); hd = D['head']; dk = mat('#1a0f22', .9); sk = mat(SKIN, .55); L = empty(hd); L.location = (0, .24, .16); cut = .16; prof = lambda a, b: [(z, max(.002, math.sqrt(max(0, 1 - (z / .34) ** 2)) * .272), 0) for z in np.linspace(a, b, 18)]
    if FACE: face.split(D, cut, L)
    for o in list(hd.children) if not FACE else []:
        if o.type != 'MESH': continue
        if abs(o.scale[0] - .27) < .001: bpy.data.objects.remove(o); continue
        if len(o.data.materials) and o.location.z > .06 and o.scale[0] > .1: o.parent = L; o.location = o.location - L.location
    for o in list(L.children):   # かみの大きい丸は、ふたの高さで切る
        if o.scale[0] > .29:
            bpy.data.objects.remove(o)
    h = mat('#1d1512', .6)
    if FACE: q = lathe([(cut - .012, .001, 0), (cut - .012, .262, 0)], dk, hd, 40, axis='z'); q.scale = (1, .93, 1); q = lathe([(0, .001, 0), (0, .262, 0)], sk, L, 40, axis='z'); q.scale = (1, .93, 1); q.location = -L.location + Vector((0, 0, cut + .004))
    else: q = lathe([(z, r * 1.1, .02) for z, r, _ in prof(cut, .338)], h, L, 40, axis='z'); q.location = (0, -.24, -.16); q = lathe([(z, r * 1.07, 0) for z, r, _ in prof(-.12, cut)], h, hd, 40, axis='z'); q.location = (0, .035, 0); q.scale = (1, .97, 1); lathe(prof(-.339, cut), sk, hd, 40, axis='z'); q = lathe([(cut + .001, .235, 0), (cut + .004, .235, 0)], dk, hd, 40, axis='z'); q = lathe([(cut + .003, .24, 0), (cut + .012, .24, 0)], sk, hd, 40, axis='z'); q.hide_render = True
    r = np.random.default_rng(8); cs = ['#ff4d42', '#3f8cff', '#ffffff', '#ffd23c', '#3fd18a', '#ff8ad0']; C = []; ym = mat('#ffe14d', .5, 0, 2)
    for i in range(40):
        P = car(cs[i % 6], (0, 1, 2)[i % 3]) if i % 5 else txt('?', 4.5, ym, None, .4); P.scale = (.062,) * 3; C.append((P, .1 + .055 * i / 40 * 20 * (T - .3) / 1.1, r.uniform(-1.7, 1.7), r.uniform(-1.3, .25), r.uniform(2.2, 3.9), r.uniform(-6, 6, 3)))
    light('AREA', (1.2, -2.4, 2.8), 130, '#ffe2c8', 1.6, None, (0, 0, 1.4)); light('AREA', (-2, 1.5, 2.4), 120, '#7f7bff', 1.4, None, (0, 0, 1.5))
    def u(t):
        k = back((t - .08) / .2); L.rotation_euler = (-1.9 * k, 0, 0); j = .012 * math.sin(t * 60); hd.rotation_euler = (.06, j, 0); hd.location.x = j; gaze(D, .02 * math.sin(t * 13), .016 * math.cos(t * 13)); brows(D, .045, .3); talk(D, .6, 1.0)
        for P, t0, vx, vy, vz, a in C: q = t - t0; P.hide_render = q < 0; P.location = (vx * q, -.05 + vy * q, 1.68 + vz * q - 4.2 * q * q); P.rotation_euler = a * q + np.array([0 if i else 1.4 for i in range(3)]); [setattr(o, 'hide_render', q < 0) for o in P.children]
        p, l = zoom(t, T, (.5, -1.7, 1.5), (.25, -2.5, 1.75), 30, 27); look(p, (0, 0, 1.62), l, .05 * math.sin(t * 4))
    return u, 1

def s12(T):   # 彼女のうしろ姿ごしに、何も知らない人
    street('night'); D = worker(); she = girl((.52, 2.3, .84), .15); hl = light('SPOT', (-6, -4, .9), 0, '#fff0d0', .1, None, (0, 0, 1), 70)
    for o in bpy.data.objects:   # 四角い明かりが、つやのある後ろ頭に映って穴に見えるのを消す
        if o.type == 'LIGHT' and o.data.type == 'AREA': o.visible_glossy = False
    def u(t):
        D['head'].rotation_euler = (.12, 0, .1 * math.sin(t * 2)); she['root'].location = (mix(.95, .5, ease(t / .8)), 2.3 - .15 * t, .84 + .012 * abs(math.sin(t * 7))); x = 6 - 12 * (t / T); hl.location = (x, -4, .9); hl.data.energy = 1500 * (1 - abs(x) / 7); hl.rotation_euler = (Vector((.2, 1.5, 1.4)) - hl.location).to_track_quat('-Z', 'Y').to_euler()
        k = ease(t / T); look((mix(-.2, .0, k), mix(4.3, 3.75, k), mix(1.75, 1.9, k)), (.05, 0, 1.15), 34, -.05, (2.2, 2.4))
    return u, 2

def s13(T):   # 正面。目だけが横へ動いて、うしろの彼女に明かりがつく
    street('night'); D = worker(); she = girl((.62, 1.15, .84), -.35); brows(she, 0, -.3); gaze(she, -.006, -.012); talk(she, 0, .7); sp = light('SPOT', (.9, -.6, 3.4), 0, '#ff5a4a', .1, None, (.62, 1.1, 1.7), 34); light('AREA', (-.9, -1.8, 1.6), 22, '#9fb4ff', .8, None, (0, 0, 1.4)); on = X.get('h2', .95)
    def u(t):
        o = t > on; sp.data.energy = (420 if (t - on) > .16 or .04 < (t - on) < .09 else 60) if o else 0; gaze(D, .024 * ease((t - .45) / .15), 0); brows(D, .045 * ease((t - .4) / .2), .3); talk(D, .1, .7); D['head'].rotation_euler = (.02, 0, .22 * ease((t - on - .1) / .25))
        for d in D['drop']: d.hide_render = t < .5
        show(she, o, hs); k = ease((t - on + .1) / .5); look((mix(.05, -.25, k), mix(-1.45, -2.2, k), mix(1.48, 1.6, k)), (mix(.0, .26, k), 0, mix(1.46, 1.5, k)), mix(34, 31, k), .05 * k, (mix(1.3, 2.9, k), 2.4))
    hs = [o for o in she['root'].children_recursive if o.hide_render]; return u, 2

def s14(T):   # 聞く彼女：下から
    street('night'); she = girl((0, 0, .84), 0); light('AREA', (.9, -1.4, .7), 36, '#ff9a80', .8, None, (0, 0, 1.8)); light('AREA', (-1.4, .9, 2.4), 60, '#7f8cff', .8, None, (0, 0, 1.8))
    def u(t):
        talk(she, .2 + .5 * abs(math.sin(t * 12)) if t < T - .25 else .05, .85); she['head'].rotation_euler = (.14, .1 * math.sin(t * 2), 0); gaze(she, 0, -.014); brows(she, .01, -.24); k = ease(t / T); look((mix(.55, .3, k), mix(-2.1, -1.7, k), mix(.95, 1.1, k)), (0, 0, 1.78), 32, -.09)
    return u, 2

def s15(T):   # 「何日目？」：顔に急に寄る
    sky('#7a0f1e', '#2a0410', 1); box((0, 2.5, 1), (12, .1, 12), mat('#a3182c', .9, 0, .25)); she = girl((0, 0, .84), 0); light('AREA', (.8, -1.6, 2.4), 60, '#ffd6c0', 1, None, (0, 0, 1.85)); light('AREA', (0, 1.6, 2.6), 160, '#ff3040', 1.4, None, (0, 0, 1.8))
    def u(t):
        talk(she, .55 * abs(math.sin(t * 13)) if t < .7 else .0, .8); she['head'].rotation_euler = (.05, .16 * ease(t / .5), 0); gaze(she, 0, 0); brows(she, .0, -.36); p, l = zoom(t, T, (.0, -2.0, 1.9), (0, -.82, 1.88), 34, 21, .3); look(p, (0, 0, 1.86), l, .1 * ease(t / .5))
    return u, 2

def s16(T):   # カレンダー：大事な日に印
    sky('#f7d9a8', '#f2b96b', 1.0); wd = mat('#d98f4e', .8); box((0, 1.6, 0), (14, .1, 10), mat('#f0a95c', .95)); box((0, 0, -.05), (14, 5, .1), wd); P = empty(); P.rotation_euler = (-.14, 0, 0); pp = mat('#fbf8f0', .8); nk = mat('#2a2f42', .7); rd = mat('#e2243c', .45, 0, .3); box((0, 0, .95), (1.7, .05, 1.8), pp, P, .02); box((0, -.01, 1.72), (1.7, .06, .3), rd, P, .02)
    for i in range(9): ring(.05, .012, nk, P).location = (-.68 + i * .17, -.02, 1.88)
    for i in range(30): o = txt(str(i + 1), .13, nk, P, .003); o.rotation_euler = (math.pi / 2, 0, 0); o.location = (-.66 + (i % 7) * .22, -.03, 1.42 - (i // 7) * .27)
    at = (-.66 + 4 * .22, -.06, 1.42 - 2 * .27); H = heart(.13, rd, P); H.location = at; H2 = [heart(.05, rd) for _ in range(6)]; light('AREA', (-1.6, -2.5, 3), 150, '#fff2dc', 1.6, None, (0, 0, 1)); light('SUN', (0, 0, 0), 1.6, '#ffe6c0', .1, None, (.5, .6, -1)); hit = X.get('j1', .5)
    def u(t):
        g = back((t - hit) / .2) if t > hit else .001; H.scale = (g,) * 3; H.location = (at[0], at[1] - .8 * (1 - ease((t - hit + .12) / .12)), at[2]); H.rotation_euler = (0, .1 * math.sin(t * 9), 0)
        for i, o in enumerate(H2): a = max(0, t - hit - .05); q = i * math.pi / 3; o.scale = (max(.001, 1 - a * 1.6),) * 3; o.location = (at[0] + math.cos(q) * a * .9, -.3, at[2] + .05 + math.sin(q) * a * .9)
        k = ease((t - hit + .2) / .45); look((mix(-.9, .1, k), mix(-3.2, -1.5, k), mix(1.5, 1.05, k)), (mix(0, .2, k), 0, mix(1.0, .92, k)), 33, mix(.1, -.06, k))
    return u, 2

def s17(T):   # 怒った彼女は、ビルより大きい
    street('night'); sky('#8a1f2a', '#1c0612', 1.0); she = girl((.9, 15.5, 11.5), -.05); she['root'].scale = (10.5,) * 3; brows(she, 0, -.36); talk(she, .35, .9); he = guy((0, -3.2, .84), math.pi); he['up'].rotation_euler = (-.12, 0, 0); er = mat('#ff2a20', .4, 0, 14)
    for q in she['pup']: q.data.materials[0] = er; q.scale = (.034, .014, .034)
    light('SPOT', (-7, -6, 9), 52000, '#ff8a68', 1.5, None, (1, 15, 21), 55); light('AREA', (9, 23, 28), 9000, '#ff5040', 8, None, (1, 16, 21)); light('SPOT', (-2.2, -8, 1.2), 500, '#fff0d0', .2, None, (0, -3, 1), 40)
    def u(t):
        gaze(she, -.004, -.03); [setattr(q, 'location', q.location) for q in she['pup']]; she['head'].rotation_euler = (.42, 0, 0); she['root'].location.z = 11.5 + .5 * abs(math.sin(t * 6)); she['up'].rotation_euler = (.1 + .12 * ease(t / T), 0, 0); he['head'].rotation_euler = (-.35, 0, .03 * math.sin(t * 50)); k = ease(t / T); look((-.7, mix(-7.6, -6.9, k), mix(.42, .5, k)), (.3, 5, mix(6.6, 7.2, k)), 18, .06)
    return u, 2

BOW = .46   # おじぎ1回の長さ（秒）。画面の回数と音もこれに合わせる
def bow(he, t, a=1.35): q = (t / BOW) % 1; k = math.sin(math.pi * min(1, q)) ** .7; he['up'].rotation_euler = (a * k, 0, 0); he['head'].rotation_euler = (.3 * k, 0, 0); return k
def s18(T):   # 地面すれすれから：頭が何度も降ってくる
    street('night'); he = guy((0, 0, .84), 0); she = girl((.75, 1.5, .84), -.3); brows(she, 0, -.3); gaze(she, -.01, -.014); talk(she, 0, .7); brows(he, .04, .35); talk(he, .3, .8); light('AREA', (-.7, -2.4, .4), 40, '#ffc89a', 1, None, (0, -.4, 1.2)); light('SPOT', (1.2, -1.2, 3.2), 300, '#ff9a7a', .3, None, (.75, 1.5, 1.7), 40)
    for d in he['drop']: d.hide_render = False
    def u(t): k = bow(he, t); gaze(he, 0, .016); p = mix(0, 1, ease(t / T)); look((mix(-.55, -.3, p), mix(-2.5, -2.3, p), mix(.32, .26, p) - .02 * k), (.12, 0, 1.12), 23, -.07)
    return u, 1

def s19(T):   # 引いていくと、見わたすかぎり頭を下げている
    sky('#1b2547', '#060a1a', 1.0); box((0, 20, -.03), (200, 200, .06), mat('#4a4f66', .95, fog=('#1b2547', 14, 46))); sc = bpy.context.scene; C, G = [], 6
    for g in range(G):
        he = guy((0, 0, .84), 0); co = bpy.data.collections.new('c'); C.append((co, he))
        for o in [he['root']] + list(he['root'].children_recursive): sc.collection.objects.unlink(o); co.objects.link(o)
    for i in range(-9, 10):
        for j in range(16): e = bpy.data.objects.new('i', None); e.instance_type = 'COLLECTION'; e.instance_collection = C[(i * 2 + j) % G][0]; sc.collection.objects.link(e); e.location = (i * 1.25 + (j % 2) * .6, j * 1.7, 0)
    light('AREA', (-3, -5, 6), 1500, '#ffc89a', 4, None, (0, 3, 0)); light('SUN', (0, 0, 0), 2.6, '#b8c0ff', .3, None, (.4, .9, -1))
    def u(t):
        for g, (_, he) in enumerate(C): bow(he, t + g * BOW / G * .6, 1.2)
        k = 1 - (1 - min(1, t / T)) ** 2.4; look((.2, mix(-2.6, -8.0, k), mix(1.3, 5.6, k)), (0, mix(0, 4.5, k), mix(1.0, .4, k)), 27, .04)
    return u, 1

def s20(T):   # 覚えていた朝：花束と、うれしい彼女
    sky('#ffd9e0', '#f7a9bd', 1.05); box((0, 6, 2), (40, .1, 24), mat('#f9c3cf', .95)); box((0, 0, -.03), (40, 16, .06), mat('#f3b3c1', .95)); she = girl((.44, .1, .84), -.45); he = guy((-.46, 0, .84), .55); smile(she, .075, .04); smile(he, .08, .04); B = empty(he['up']); B.location = (.06, -.42, .36); B.rotation_euler = (-.25, 0, 0); lathe([(-.24, .035, 0), (.1, .16, 0)], mat('#fff6ea', .8), B, 28, axis='z'); r = np.random.default_rng(6); cs = ['#ff5470', '#ff9a3c', '#ffffff', '#ffd23c', '#8d6bff']
    for i in range(24): a = i * 2.4; d = .155 * math.sqrt(i / 24); ball((d * math.cos(a), d * math.sin(a), .14 + .07 * (1 - i / 24)), .05, mat(cs[i % 5], .7), B, 16)
    for i in range(8): a = i * .8; q = ball((.17 * math.cos(a), .17 * math.sin(a), .1), (.05, .05, .02), mat('#4f9a5a', .8), B, 12)
    s = mat(SKIN, .55); limb((.27, 0, .56), (.32, -.22, .36), .066, mat('#33507f', .8), he['up'], .058); limb((.32, -.22, .36), (.1, -.4, .24), .056, mat('#33507f', .8), he['up'], .05); ball((.08, -.41, .24), .062, s, he['up'], 16); rd = mat('#ff3d64', .4, 0, .4); H = [(heart(r.uniform(.05, .12), rd), *r.uniform((-1.0, -.5, 0, 0), (1.0, .9, 1, 6))) for _ in range(16)]
    light('AREA', (-1.5, -3, 3), 170, '#fff3e6', 2, None, (0, 0, 1.4)); light('SUN', (0, 0, 0), 1.6, '#ffe9d0', .1, None, (.5, .7, -1))
    def u(t):
        he['up'].rotation_euler = (.1 + .1 * back(t / .3), 0, 0); she['root'].location.z = .84 + .05 * abs(math.sin(t * 9)); blink(she, .9 if t > .25 else 0); blink(he, 0); brows(she, .035, .12); brows(he, .03, .1); gaze(he, .014, 0); she['head'].rotation_euler = (.03, .1 * math.sin(t * 5), 0)
        for o, x, y, z, p in H: a = (z + t * .55) % 1; o.location = (x + .06 * math.sin(t * 3 + p), y + .3, .5 + 2.3 * a); o.rotation_euler = (0, .2 * math.sin(t * 4 + p), t * 2 + p)
        k = ease(t / T); look((mix(-.7, .25, k), mix(-3.3, -2.75, k), mix(1.3, 1.5, k)), (0, 0, 1.4), 33, 0)
    return u, 2

def main(G):
    """せりふの時刻（X）と長さに合わせて、頼まれたカットを描く"""
    out, pl, names = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]; only = [int(x) for x in sys.argv[4].split(',')] if len(sys.argv) > 4 else None; cut = {c[2]: c for c in pl['cuts'] if c[2][0] != 'p'}
    for n in (list(cut) if names == 'all' else names.split(',')):
        a, b, _ = cut[n]; G['X'] = {f'{k}{i}': c - a for k, l in pl['lines'].items() for i, c in enumerate(l['c'])}; T = b - a; reset(); u, step = G[n](T); F = math.ceil(T * FPS) + 4; shoot(n, F, u, out, [round(q * F / 100) for q in only] if only and G.get('PCT') else only, step)
if __name__ == '__main__': main(globals())
