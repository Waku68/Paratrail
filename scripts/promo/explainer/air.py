# 飛行機の動画（D）の3D：旅客機・燃料切れ・セスナと給油の車・雲をぬける
from lib import *

def airliner(body='#dfe3ee', tail='#16204F', stripe='#F74D7E', lit=6, nav=900):
    P = empty(); b = mat(body, .3); t = mat(tail, .35); g = mat('#8b93a8', .3, .6); dark = mat('#05070f', .15); win = mat('#ffd9a0', .4, 0, lit); st = mat(stripe, .35)
    # 胴体（長さ 38、機首が +x）
    prof = [(19, .05, -.35), (18.7, .55, -.3), (18, 1.05, -.2), (16.8, 1.5, -.08), (15, 1.85, 0), (12.5, 2, 0), (-6, 2, 0), (-10, 1.75, .22), (-14, 1.15, .75), (-17.5, .5, 1.3), (-19, .12, 1.6)]
    lathe(prof, b, P, 40)
    for y in (1, -1):
        slab(((4.5, y * 1.6, -.9), (-2.2, y * 1.6, -.9)), ((-4.8, y * 17.5, .9), (-6.6, y * 17.5, .9)), .42, b, P)
        slab(((-4.8, y * 17.5, .9), (-6.6, y * 17.5, .9)), ((-6.6, y * 18.1, 2.7), (-7.5, y * 18.1, 2.7)), .12, st, P)
        slab(((-14, y * .7, 1), (-17, y * .7, 1)), ((-17.2, y * 6.4, 1.5), (-18.6, y * 6.4, 1.5)), .2, b, P)
        e = lathe([(3.6, .82, 0), (3.4, 1.0, 0), (2.4, 1.12, 0), (.6, 1.0, 0), (-.8, .68, 0)], b, P, 28); e.location = (.6, y * 6, -2.3)
        f = lathe([(3.55, .8, 0), (3.2, .78, 0)], dark, P, 28); f.location = (.68, y * 6, -2.3); s = lathe([(3.75, .05, 0), (3.5, .26, 0)], g, P, 16); s.location = (.72, y * 6, -2.3)
        box((.6, y * 6, -1.35), (2.6, .22, 1.1), g, P)
        for i in range(44):
            x = 12.2 - i * .46
            if 1.6 < x < 2.1: continue
            v = [(x + dx, y * math.sqrt(max(0, 2.02 ** 2 - z * z)), z) for dx, z in ((-.12, .32), (.12, .32), (.12, .72), (-.12, .72))]; mesh(v, [(0, 1, 2, 3)], win, P, False)
    # 操縦席の窓：胴体の表面にそわせる
    px, pr, pz = [p[0] for p in prof][::-1], [p[1] for p in prof][::-1], [p[2] for p in prof][::-1]
    def skin(x, a): r = np.interp(x, px, pr) + .03; return (x, r * math.cos(a), np.interp(x, px, pz) + r * math.sin(a))
    for y in (1, -1):
        for a0, a1, x0, x1 in ((88, 62, 17.5, 16.6), (58, 36, 17.45, 16.5), (32, 14, 17.2, 16.2)):
            n = 5; v, f = [], []
            for i in range(n):
                for j in range(n): ang = math.radians(mix(a0, a1, j / (n - 1))); v.append(skin(mix(x0, x1, i / (n - 1)), ang if y > 0 else math.pi - ang))
            f = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(n - 1) for j in range(n - 1)]; mesh(v, f, dark, P)
    slab(((-12, 0, 1.6), (-17.5, 0, 1.6)), ((-17.2, 0, 8.2), (-19.4, 0, 8.2)), .3, t, P)
    L = [light('POINT', (-5.6, 17.9, 1.4), nav, '#ff2a2a', .1, P), light('POINT', (-5.6, -17.9, 1.4), nav, '#22ff66', .1, P)]
    ball((-5.4, 17.9, 1.1), .16, mat('#ff2a2a', .5, 0, 60), P, 12); ball((-5.4, -17.9, 1.1), .16, mat('#22ff66', .5, 0, 60), P, 12)
    return P, win

def cessna():
    P = empty(); w = mat('#e8e4da', .35); r = mat('#b8352c', .4); d = mat('#0a0d16', .15); g = mat('#777777', .3, .7); lit = mat('#ffc27a', .5, 0, 3)
    lathe([(3.1, (.3, .3), 0), (2.9, (.48, .45), 0), (1.7, (.58, .55), .05), (1.2, (.62, .82), .3), (-.6, (.62, .85), .32), (-1.6, (.5, .6), .25), (-4.6, (.12, .2), .42)], w, P, 28, .75)
    for y in (1, -1):
        slab(((1.15, 0, 1.2), (-.5, 0, 1.2)), ((.95, y * 5.5, 1.36), (-.2, y * 5.5, 1.36)), .11, w, P); slab(((.95, y * 4.6, 1.34), (-.25, y * 4.6, 1.34)), ((.95, y * 5.55, 1.37), (-.2, y * 5.55, 1.37)), .13, r, P)
        slab(((-3.8, 0, .5), (-4.7, 0, .5)), ((-4.05, y * 1.75, .5), (-4.65, y * 1.75, .5)), .06, w, P); tube([(.35, y * .6, -.25), (.35, y * 2.6, 1.22)], .045, w, P)
        tube([(-.1, y * .5, -.4), (-.15, y * 1.15, -1.05)], .05, g, P); q = lathe([(-.09, .3, 0), (.09, .3, 0)], d, P, 24); q.rotation_euler = (0, 0, math.pi / 2); q.location = (-.15, y * 1.22, -1.1)
        mesh([(1.05, y * .635, .35), (-.5, y * .635, .35), (-.4, y * .6, .95), (.75, y * .6, .95)], [(0, 1, 2, 3)], lit, P, False)
        box((-1.3, y * .56, .1), (3.4, .03, .12), r, P)
        for x in (.6, -.1): ball((x, y * .645, .58), (.13, .015, .15), d, P, 16); ball((x, y * .645, .36), (.2, .015, .14), d, P, 16)
    q = lathe([(-.08, .24, 0), (.08, .24, 0)], d, P, 24); q.rotation_euler = (0, 0, math.pi / 2); q.location = (2.4, 0, -1.02); tube([(2.4, 0, -.3), (2.4, 0, -1)], .05, g, P)
    slab(((-3.6, 0, .55), (-4.7, 0, .55)), ((-4.4, 0, 1.9), (-4.95, 0, 1.9)), .07, r, P); ball((3.2, 0, 0), .2, r, P, 16)
    pm = mat('#9aa3b8', .4); pm.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .16; prop = lathe([(3.2, 1.05, 0), (3.21, 1.05, 0)], pm, P, 32); bl = box((3.22, 0, 0), (.04, .14, 2.05), d, P)
    return P, bl

def truck():
    P = empty(); c = mat('#2f6f8f', .35); d = mat('#0b0d14', .4); t = mat('#c9b48a', .5); g = mat('#888899', .3, .7); skin = mat('#c98f6a', .6); sh = mat('#d8dbe6', .7)
    box((1.6, 0, 1.0), (2.1, 1.9, .75), c, P, .16); box((.75, 0, 1.6), (1.35, 1.75, .8), c, P, .2); box((-1.5, 0, .95), (3.3, 1.95, .5), c, P, .06); box((-1.5, 0, 1.1), (3.0, 1.7, .5), d, P)
    for y in (1, -1):
        mesh([(1.25, y * .885, 1.42), (.3, y * .885, 1.42), (.35, y * .885, 1.88), (1.0, y * .885, 1.88)], [(0, 1, 2, 3)], d, P, False)
        for x in (1.75, -2.0): q = lathe([(-.15, .46, 0), (.15, .46, 0)], d, P, 28); q.rotation_euler = (0, 0, math.pi / 2); q.location = (x, y * .9, .46); h = lathe([(-.16, .2, 0), (.16, .2, 0)], g, P, 20); h.rotation_euler = q.rotation_euler; h.location = q.location
        ball((2.66, y * .65, 1.08), (.05, .17, .15), mat('#fff0c8', .5, 0, 40), P, 16); ball((-3.17, y * .8, 1.0), (.03, .08, .14), mat('#ff2222', .5, 0, 12), P, 12)
    light('SPOT', (2.8, 0, 1.1), 9000, '#ffe2ae', .2, P, (14, 0, -.4), 70); light('POINT', (-3.5, 0, 1), 60, '#ff3322', .2, P)
    k = lathe([(-.62, .5, 0), (.62, .5, 0)], t, P, 28); k.rotation_euler = (0, 0, math.pi / 2); k.location = (-.65, 0, 1.75)
    # 荷台の人（ホースを持ちあげる）
    lathe([(1.3, .2, 0), (1.9, .24, 0), (2.35, .26, 0), (2.5, .1, 0)], sh, P, 20, axis='z').location = (-2.0, 0, 0); ball((-2.0, 0, 2.72), .19, skin, P, 20); ball((-2.02, 0, 2.8), (.23, .23, .13), mat('#7a2b22', .7), P, 20)
    tube([(-2, .24, 2.35), (-1.85, .3, 2.7), (-1.6, .1, 3.0)], .07, sh, P); tube([(-2, -.24, 2.35), (-1.85, -.3, 2.6), (-1.65, -.05, 2.85)], .07, sh, P)
    return P

NIGHT = ('#1c2b55', '#04060f'); FOG = '#1b2950'
def night_sea(z=-24): return clouds('#8e9cc8', (FOG, 70, 330), z)

def d1(out, only):   # 夜、雲の上を飛ぶ旅客機
    reset(); sky(*NIGHT, 1, 5); P, win = airliner(); sea = night_sea(); light('SUN', (0, 0, 0), 1.5, '#9db8ff', .02, None, (-1, .7, -.55)); light('AREA', (22, 24, 20), 9000, '#8fb0ff', 14, None, (0, 0, 0))
    b = light('POINT', (0, 0, 3), 0, '#ff3030', .3, P)
    def u(t):
        P.location = (0, 0, .25 * math.sin(t * 1.7)); P.rotation_euler = (.03 * math.sin(t * 1.1), -.02, 0); sea.location.x = -t * 26; b.data.energy = 4000 if (t % 1) < .1 else 0
        k = ease(t / 2.2); a = mix(.16, .5, k); d = mix(33, 58, k); look((d * math.cos(a), d * math.sin(a), mix(-1.2, 9, k)), (mix(8, 0, k), 0, mix(1.2, -.5, k)), 34, mix(-.16, .02, k))
    shoot('d1', 54, u, out, only, 2)

def d2(out, only):   # 燃料がなくなって、窓の明かりが消え、機首が下がる
    reset(); sky(*NIGHT, 1, 5); P, win = airliner(); sea = night_sea(-30); light('SUN', (0, 0, 0), 1.4, '#9db8ff', .02, None, (-1, -.8, -.5)); light('AREA', (16, -26, 16), 9000, '#8fb0ff', 14, None, (0, 0, 0)); em = emission(win)
    def u(t):
        k = ease((t - 1.5) / 1.4); sea.location.x = -t * 24; em.default_value = (6 if t < 1.35 or 1.5 < t < 1.6 else (0 if t > 1.35 else 6))
        P.rotation_euler = (.16 * k, .34 * k, 0); P.location = (6 * k, 0, -13 * k * k)
        look((mix(46, 43, k), -29, 4), (1, 0, mix(-.5, -6, k)), 34, .04 * math.sin(t * 2) + .05 * k)
    shoot('d2', 84, u, out, only, 2)

def d3(out, only):   # 1958年、ラスベガス：小さなセスナが、走る車からホースで給油する
    reset(); sky('#5a3a4a', '#060918', 1, 4); C, bl = cessna(); T = truck(); fog = ('#4a3345', 40, 210)
    g = mat('#4d3a31', .95, fog=fog); ground = [box((x, 0, -.06), (60, 400, .1), g) for x in ()]; land = terrain((420, 420), 260, lambda X, Y: np.where(np.abs(Y) < 6, -.05, np.minimum(1, (np.abs(Y) - 6) / 30) * noise(X / 7, Y / 7, 3) * 1.6), g, (60, 0, -.05))
    road = box((40, 0, -.01), (500, 8, .06), mat('#23242b', .8, fog=fog)); dash = [box((x, 0, .035), (2.4, .16, .02), mat('#e6c04a', .7, 0, .25)) for x in range(-120, 200, 8)]
    mt = terrain((700, 90), 200, lambda X, Y: np.maximum(0, 1 - np.abs(Y - 170) / 45) * (8 + 26 * noise(X / 34, X * 0, 5) + 7 * noise(X / 9, Y / 9, 6)), mat('#2b2038', 1, fog=('#3a2a40', 100, 420)), (60, 170, 0))
    cac = []; cm = mat('#3f6b45', .8, fog=fog)
    for i in range(46):
        e = empty(); h = 1.6 + 1.8 * rng.random(); lathe([(0, .2, 0), (h, .19, 0), (h + .16, .05, 0)], cm, e, 12, axis='z'); tube([(0, 0, h * .45), (.6, 0, h * .45), (.62, 0, h * .85)], .11, cm, e)
        side = 1 if rng.random() < .72 else -1; e.location = (rng.uniform(-90, 170), side * rng.uniform(9, 46) if side > 0 else -rng.uniform(17, 24), 0); e.rotation_euler = (0, 0, rng.uniform(0, 3)); cac.append((e, e.location.x))
    light('SUN', (0, 0, 0), 1.1, '#9fb4ff', .03, None, (.5, .9, -.7)); light('AREA', (6, -15, 11), 2600, '#ffb98a', 9, None, (0, 0, 2)); hm = mat('#15161c', .5); hose = [tube([(-1.6, 0, 2.95), (-1.9, -.1, 3.4), (-1.3, .05, 4.1), (-.6, 0, 4.9)], .055, hm)]
    def u(t):
        v = 24; cz = 5.4 + .16 * math.sin(t * 2.3) + .05 * math.sin(t * 7); cx = .25 * math.sin(t * 1.3); C.location = (cx, 0, cz); C.rotation_euler = (.05 * math.sin(t * 1.9), -.03 + .02 * math.sin(t * 2.7), 0); bl.rotation_euler = (t * 47, 0, 0)
        T.location = (0, 0, .02 * math.sin(t * 31)); pts = [(-1.6, 0, 2.95), (-2.1, -.15, 3.3), (-1.7 + cx, .1, cz - 1.2), (-.7 + cx, 0, cz - .45)]
        for p, q in zip(hose[0].data.splines[0].points, pts): p.co = (*q, 1)
        for d, x in zip(dash, range(-120, 200, 8)): d.location.x = -((t * v) % 8)
        for e, x in cac: e.location.x = (x - t * v + 90) % 260 - 90
        land.location.x = -(t * v) * .5 if t < 9 else 0
        k = ease(t / 4.8); look((mix(9.5, 13.5, k), mix(-11, -15.5, k), mix(2.3, 3.6, k)), (mix(-.2, .4, k), 0, mix(4.4, 3.4, k)), 34, .02 * math.sin(t * 1.4))
    shoot('d3', 150, u, out, only)

def d4(out, only):   # 暗い雲の中から、朝のピンクの空へぬける
    reset(view='Standard', look='None'); bg = sky('#ffe3d2', '#f0a3bd', 1.0); P, win = airliner('#fff6f4', '#16204F', '#F74D7E', 1.5, 0)
    sea = clouds('#fdeaf0', ('#ffdcd2', 90, 340), -23); light('SUN', (0, 0, 0), 2.2, '#ffd9b0', .05, None, (-.9, -.35, -.35)); light('AREA', (20, 26, 14), 3500, '#ffe0ea', 18, None, (0, 0, 0))
    def u(t):
        k = ease(t / 1.5); P.location = (mix(-34, 4, k), 0, mix(-24, 1, 1 - (1 - min(1, t / 1.3)) ** 2.2)); P.rotation_euler = (mix(-.25, -.05, k), mix(-.55, -.09, k), 0); sea.location.x = -t * 26
        look((50, 27, mix(1, 4, k)), (mix(-6, 0, k), 0, mix(-5, .5, k)), 34, mix(.1, -.03, k))
    shoot('d4', 54, u, out, only)

def d5(out, only):   # 着陸しないで、朝日のほうへ飛んでいく
    reset(view='Standard', look='None'); sky('#ffe3d2', '#f0a3bd', 1.0); P, win = airliner('#fff6f4', '#16204F', '#F74D7E', 1.5, 0); P.scale = (1, 1, 1)
    sea = clouds('#fdeaf0', ('#ffdcd2', 90, 340), -23); light('SUN', (0, 0, 0), 2.0, '#ffd9b0', .05, None, (-.8, .3, -.45)); light('AREA', (-30, -20, 16), 3500, '#ffe0ea', 18, None, (0, 0, 0)); box((330, 0, 6), (.1, .1, .1), mat('#fff3d6')); s = ball((335, -8, 16), 26, mat('#fff3d6', 1, 0, 1.2), None, 48)
    def u(t): P.location = (mix(-6, 34, t / 2.2), mix(0, -3, t / 2.2), mix(0, 5, ease(t / 2.4))); P.rotation_euler = (.05 * math.sin(t * 1.6), -.07, -.04); sea.location.x = -t * 20; look((-48, 13, 8), (mix(0, 30, t / 2.4), -1, mix(1, 6, t / 2.4)), 32, .02)
    shoot('d5', 72, u, out, only, 2)

if __name__ == '__main__':
    out, names, only = sys.argv[1], sys.argv[2].split(','), ([int(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else None)
    for n in names: globals()[n](out, only)
