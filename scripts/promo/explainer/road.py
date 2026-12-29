# 交通量調査の動画（日本語）の3D：道ばたで数える人・暑い寒い眠い・うしろに立つ人・頭を下げつづける
from lib import *
from brain import person, gaze, brows, talk, SKIN, SKIN2

def limb(a, b, r, m, parent, r2=None):
    """a から b へのまっすぐな手足（両はしは丸い）"""
    a, b = Vector(a), Vector(b); o = lathe([(0, r, 0), ((b - a).length, r2 or r, 0)], m, parent, 16, axis='z'); o.location = a; o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler(); ball(a, r, m, parent, 16); ball(b, r2 or r, m, parent, 16)

def human(skin, hair, shirt, long=False, sit=False, arms='down', pants='#2a2f42'):
    """体つきの人。腰が原点、正面は -y。up をまわすとおじぎになる"""
    D = person(skin, hair, shirt, long); R = empty(); U = empty(R); s, c, p, sh = mat(skin, .55), mat(shirt, .8), mat(pants, .85), mat('#e8e6e0', .5)
    for o in list(D['root'].children):
        if o.type == 'MESH': bpy.data.objects.remove(o)
    for o in list(D['head'].children):   # ほおの丸は、近くで見るとふくらんで見えるので外す
        if long and abs(abs(o.location.x) - .165) < .001: bpy.data.objects.remove(o)
    D['head'].parent = U; D['head'].location = (0, 0, 1.03); D.update(root=R, up=U)
    lathe([(-.04, (.2, .16), 0), (.05, (.25, .185), 0), (.35, (.27, .19), 0), (.55, (.29, .185), 0), (.66, (.2, .15), 0), (.72, (.09, .09), 0)], c, U, 36, axis='z'); lathe([(.66, .085, 0), (.95, .085, 0)], s, U, 20, axis='z')
    for x in (1, -1):
        if sit: limb((x * .12, 0, .04), (x * .16, -.46, .06), .1, p, R, .08); limb((x * .16, -.46, .06), (x * .17, -.42, -.36), .08, p, R, .065); ball((x * .17, -.49, -.42), (.075, .15, .06), sh, R, 20)
        else: limb((x * .11, 0, .02), (x * .13, 0, -.72), .1, p, R, .07); ball((x * .13, -.06, -.78), (.075, .15, .06), sh, R, 20)
        S = (x * .27, 0, .56)
        if arms == 'lap': e, h = (x * .36, -.12, .28), (x * .13, -.36, .24)
        elif arms == 'cross': e, h = (x * .35, -.1, .27), (-x * .12, -.24, .34 + x * .04)
        else: e, h = (x * .34, .02, .28), (x * .3, -.06, .0)
        limb(S, e, .072, c, U, .062); limb(e, h, .06, c, U, .05); ball(h, (.055, .06, .055), s, U, 16)
    return D

def worker():
    D = human(SKIN, '#1d1512', '#33507f', False, True, 'lap'); U, R = D['up'], D['root']; v, y = mat('#f0641e', .7), mat('#e9f25a', .5, 0, .25); m, d, g = mat('#c9cfdb', .25, .8), mat('#10131c', .5), mat('#8d94a5', .35, .7)
    lathe([(.04, (.262, .197), 0), (.35, (.283, .203), 0), (.55, (.3, .197), 0), (.645, (.215, .163), 0)], v, U, 36, axis='z')
    for z, a, b in ((.2, .279, .209), (.42, .297, .212)): lathe([(z, (a, b), 0), (z + .06, (a + .004, b + .001), 0)], y, U, 36, axis='z')
    # 数える板：ボタンつきの数取り器が4つ
    B = empty(U); B.location = (0, -.4, .19); B.rotation_euler = (.35, 0, 0); box((0, 0, 0), (.42, .26, .03), mat('#d8d2c2', .6), B, .01)
    D['btn'] = []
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
    for l in D['lid']: l.hide_render = k < .03; l.rotation_euler = (mix(-1.1, .35, k), 0, 0); l.scale = (.067, .05, .066)

CARS = [(.25, 0, '#c8453a', 0), (.95, 1, '#e9e7e1', 1), (1.7, 0, '#3f6fae', 0), (2.25, 1, '#4c9a72', 2), (2.95, 0, '#e2b23c', 0), (3.5, 1, '#d8dce4', 0), (4.15, 0, '#5b6375', 1)]
def g1(out, only):   # 肩ごしに道を見る。車が通るたびに数える（通る時刻は CARS。画面の数字と音もこれに合わせる）
    reset(); street('day'); D = worker(); cs = [(t0, l, car(c, k)) for t0, l, c, k in CARS]
    def u(t):
        for t0, l, o in cs: s = 1 if l == 0 else -1; o.location = (s * (t - t0) * 13, -3.5 if l == 0 else -7.0, -.12); o.rotation_euler = (0, 0, 0 if s > 0 else math.pi)
        n = min(CARS, key=lambda q: abs(q[0] - t)); d = t - n[0]; D['head'].rotation_euler = (.12, 0, max(-.35, min(.35, d * .8)) * (1 if n[1] == 0 else -1))
        k = ease(t / 3.4); look((mix(1.75, 1.15, k), mix(2.7, 2.1, k), mix(2.15, 1.85, k)), (mix(-.35, -.3, k), -3.2, mix(.55, .5, k)), 27)
    shoot('g1', 102, u, out, only)

def g2(out, only):   # 正面。余裕の顔で、親指で押す
    reset(); street('day'); D = worker()
    def u(t):
        gaze(D, .016 * math.sin(t * 2.2), -.004); D['head'].rotation_euler = (.05 + .02 * math.sin(t * 3), 0, .16 * math.sin(t * 1.5)); brows(D, .018, .04); talk(D, .02, 1.2); blink(D, 1 if 1.5 < t < 1.6 else 0)
        for i, b in enumerate(D['btn']): b.location.z = -.014 * (math.sin(t * 9 + i * 2) > .6)
        k = ease(t / 6.4); look((mix(.95, .6, k), mix(-2.5, -2.15, k), mix(1.25, 1.35, k)), (0, 0, mix(1.05, 1.12, k)), 36, 0, (2.3, 1.6))
    shoot('g2', 200, u, out, only, 2)

def bad(name, mode, n, out, only):
    reset(); street(mode, mode == 'snow'); D = worker(); hot, snow = mode == 'hot', mode == 'snow'; r = np.random.default_rng(3); F = []
    if hot:
        for d in D['drop']: d.hide_render = False
    if snow:
        w = mat('#ffffff', .9, 0, .5); F = [(ball((0, 0, 0), .009, w, None, 8), *r.uniform((-1.3, -1.1, 0), (1.3, 1.2, 3))) for _ in range(230)]; ball((0, .0, .33), (.24, .24, .1), w, D['head'], 24); sc = mat('#b8352c', .9); lathe([(.68, (.17, .16), 0), (.75, (.19, .18), 0), (.83, (.16, .15), 0)], sc, D['up'], 28, axis='z')
        for x in (1, -1): ball((x * .27, 0, .6), (.1, .13, .05), w, D['up'], 16)
    def u(t):
        sh = .008 * math.sin(t * 75) if snow else 0; D['up'].location = (sh, 0, 0); D['head'].rotation_euler = (.1, -.12 if hot else 0, sh * 2); gaze(D, 0, .012 if hot else 0); brows(D, .01, .3); talk(D, .3 + .15 * math.sin(t * 9) if hot else .05 + .05 * abs(math.sin(t * 38)), .8); blink(D, .45 if hot else .5)
        for i, d in enumerate(D['drop']): d.location.z = d['z'] - .16 * ((t * .9 + i * .33) % 1)
        for o, x, y, z in F: o.location = (x + .1 * math.sin(t * 2 + z * 5), y, (z - t * 1.1) % 3)
        look((.25, -1.75 + .12 * t, 1.42), (0, 0, 1.33), 38, 0, (1.7, 2.4))
    shoot(name, n, u, out, only, 2)
def g3(out, only): bad('g3', 'hot', 45, out, only)
def g4(out, only): bad('g4', 'snow', 28, out, only)

def g5(out, only):   # 夜。まぶたが落ちて、車の光だけが通りすぎる。はっと起きて、うしろの気配に気づく
    reset(); street('night'); D = worker(); she = human(SKIN2, '#3a1f1a', '#b84a66', True, False, 'cross', '#d9cfc4'); she['root'].location = (.98, .95, .84); she['root'].rotation_euler = (0, 0, -.5); brows(she, .0, -.28); gaze(she, 0, -.012); talk(she, 0, .75); hl = light('SPOT', (-6, -3, .8), 0, '#fff0d0', .1, None, (0, 0, 1), 60)
    def u(t):
        w = ease((t - 5.05) / .12); d = ease(t / 1.6) * (1 - w); nod = .34 * d + .05 * math.sin(t * 2.2) * d; D['head'].rotation_euler = (nod, .1 * d, 0); blink(D, .55 + .45 * ease(t / 1.4) if t < 5.05 else 0); talk(D, .14 * d + .1 * w, .75); brows(D, .03 * w, .2 * w); gaze(D, .02 * ease((t - 6.3) / .3), 0)
        x = -7 + 14 * ((t / 1.25) % 1); hl.location = (x, -3.2, .8); hl.data.energy = 900 * (1 - abs(x) / 7); hl.rotation_euler = (Vector((0, 0, 1.2)) - hl.location).to_track_quat('-Z', 'Y').to_euler()
        vis = t > 5.0; [setattr(o, 'hide_render', not vis) for o in she['root'].children_recursive if o not in hid]
        k = ease((t - 5.3) / 2.6); look((mix(.3, -.55, k), mix(-1.75, -2.35, k), mix(1.42, 1.62, k)), (mix(0, .3, k), 0, mix(1.3, 1.42, k)), mix(38, 35, k), 0, (mix(1.7, 3.0, ease((t - 6.6) / .8)), 2.0))
    hid = [o for o in she['root'].children_recursive if o.hide_render]; shoot('g5', 280, u, out, only, 2)

def g6(out, only):   # 聞く人
    reset(); street('night'); she = human(SKIN2, '#3a1f1a', '#b84a66', True, False, 'cross', '#d9cfc4'); she['root'].location = (0, 0, .84); light('AREA', (1.0, -1.8, 2.2), 26, '#ffd6b0', 1, None, (0, 0, 1.8))
    def u(t):
        o = max([math.sin(math.pi * (t - a) / (b - a)) ** .3 * (.35 + .4 * abs(math.sin(t * 13 + a))) if a < t < b else 0 for a, b in ((.15, .45), (.65, 1.0), (1.1, 1.95))]); talk(she, o, 1 - .2 * o); she['head'].rotation_euler = (.04, .13 * ease((t - 1.0) / .6), 0); gaze(she, 0, 0); brows(she, .012, -.2); blink(she, 1 if .5 < t < .6 else 0)
        k = ease(t / 2.4); look((mix(.3, .15, k), mix(-1.9, -1.55, k), 1.92), (0, 0, 1.86), 42, 0, (1.6, 2.0))
    shoot('g6', 73, u, out, only, 2)

BOW = 1.0   # おじぎ1回の長さ（秒）。画面の回数と音もこれに合わせる
def g7(out, only):   # 頭を下げつづける
    reset(); street('night'); she = human(SKIN2, '#3a1f1a', '#b84a66', True, False, 'cross', '#d9cfc4'); she['root'].location = (.74, .05, .84); she['root'].rotation_euler = (0, 0, -.75); he = human(SKIN, '#1d1512', '#33507f'); he['root'].location = (-.86, -.1, .84); he['root'].rotation_euler = (0, 0, .95); brows(she, 0, -.32); talk(she, 0, .7); gaze(she, -.012, -.012); brows(he, .03, .3); talk(he, .12, .7)
    for d in he['drop']: d.hide_render = False
    def u(t):
        q = (t / BOW) % 1; a = 1.12 * (math.sin(math.pi * min(1, q * 1.15)) ** .8 if q * 1.15 < 1 else 0); he['up'].rotation_euler = (a, 0, 0); he['head'].rotation_euler = (.25 * a, 0, 0); she['head'].rotation_euler = (.05, .05, .06 * math.sin(t * 1.3)); blink(she, 1 if 2.4 < t < 2.5 else 0)
        k = ease(t / 6.2); look((mix(.1, 0, k), mix(-5.0, -4.2, k), mix(1.5, 1.45, k)), (0, 0, mix(1.12, 1.2, k)), 34)
    shoot('g7', 196, u, out, only, 2)

if __name__ == '__main__':
    out, names, only = sys.argv[1], sys.argv[2].split(','), ([int(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else None)
    for n in names: globals()[n](out, only)
