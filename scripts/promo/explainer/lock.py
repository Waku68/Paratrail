# 橋から愛の南京錠を外す（パリ）の動画（日本語）の3D。せりふの一言ごとに1カット（b01〜b21）。人は road.py・wife.py、海は puffer.py の部品を使う
# 使い方：lock.py <書き出すフォルダ> <plan.json> <b01,b02… か all> [コマ番号,…（見本）]
import road, puffer as P_
from road import *
from wife import helmet, runner, run, limb_

PCT = True   # 見本のコマは、長さの何%かで指定する
GOLD, LC = '#d9a520', ('#d9a520', '#c8423a', '#c9ced6', '#3f6fc4', '#b5772c', '#e58aa5')
def lockgeo(k=8):
    """南京錠1つ分の点と面（四角い体と、上の輪）。大きさ 1 は、体の幅 1"""
    v = [(x * .5, y * .17, z * .42 - .42) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]; f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]; b = len(v); path = [(-.32, 0)] + [(-.32 * math.cos(a), .22 + .32 * math.sin(a)) for a in np.linspace(0, math.pi, k)] + [(.32, 0)]
    for i, (x, z) in enumerate(path): a = -math.pi / 2 if i in (0, len(path) - 1) else math.pi * (i - 1) / (k - 1); s = math.copysign(1, 1); nx, nz = (math.cos(a), -math.sin(a)) if 0 < i < len(path) - 1 else ((1, 0) if i == 0 else (-1, 0)); v += [(x + nx * .07, .0, z + nz * .07), (x, .07, z), (x - nx * .07, 0, z - nz * .07), (x, -.07, z)]
    for i in range(len(path) - 1): f += [(b + i * 4 + j, b + i * 4 + (j + 1) % 4, b + i * 4 + 4 + (j + 1) % 4, b + i * 4 + 4 + j) for j in range(4)]
    return np.array(v, float), f
LG = lockgeo()
def locks(pts, s=.13, seed=1, parent=None, tilt=.35, flat=True):
    """たくさんの南京錠を、色ごとに1つの形にまとめる。pts は (x, y, z) の並び"""
    r = np.random.default_rng(seed); G = [[] for _ in LC]; out = []
    for p in pts: G[r.choice(6, p=[.36, .14, .22, .12, .1, .06])].append(p)
    for c, g in zip(LC, G):
        if not g: continue
        V, F = [], []
        for p in g:
            a, b, q, k = r.normal(0, tilt), (r.normal(0, .5) if flat else r.uniform(0, 6.3)), (0 if flat else r.uniform(-1.4, 1.4)), s * r.uniform(.75, 1.25); m = Euler_(q, a, b); n = len(V) * len(LG[0]); V.append(LG[0] * k @ m.T + np.array(p)); F += [tuple(i + n for i in f) for f in LG[1]]
        out.append(mesh(np.concatenate(V), F, mat(c, .28, .75), parent, smooth=False))
    return out
def Euler_(a, b, c): ca, sa, cb, sb, cc, sc = math.cos(a), math.sin(a), math.cos(b), math.sin(b), math.cos(c), math.sin(c); return np.array([[cc, -sc, 0], [sc, cc, 0], [0, 0, 1]]) @ np.array([[cb, 0, sb], [0, 1, 0], [-sb, 0, cb]]) @ np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]])
def biglock(col=GOLD, parent=None, face=None):
    """大きく写す南京錠。輪（bow）を上げ下げできる"""
    P = empty(parent); m, st = mat(col, .25, .8), mat('#cfd5dd', .15, .95); o = box((0, 0, -.42), (1, .36, .86), m, P, .12); B = empty(P); tube([(-.32, 0, -.1), (-.32, 0, .2), (-.3, 0, .5), (0, 0, .66), (.3, 0, .5), (.32, 0, .2), (.32, 0, -.1)], .075, st, B); D = {'root': P, 'bow': B}
    if face == 'heart': h = heart(.2, mat('#d8243c', .4, 0, .25), P); h.location = (0, -.19, -.42)
    elif face == 'key': kb = mat('#2a1c08', .8); ball((0, -.175, -.36), (.09, .02, .09), kb, P, 18); box((0, -.175, -.52), (.07, .03, .22), kb, P)
    return D
def goldkey(s=1.0, parent=None):
    P = empty(parent); m = mat('#ffc62e', .2, .85, .12); q = empty(P); ring(.22, .06, m, q); q.rotation_euler = (math.pi / 2, 0, 0); q.location = (0, 0, .5); tube([(0, 0, .28), (0, 0, -.1), (0, 0, -.5)], .055, m, P); [box((.11, 0, z), (.2, .07, .08), m, P) for z in (-.44, -.28)]; P.scale = (s,) * 3; return P
def rail(xs, kind='mesh', n=230, seed=1, parent=None, bulge=1.0, y=0):
    """手すり。1区画は幅2。mesh は金網と南京錠、glass は透明な板、None は枠だけ。区画ごとの入れ物を返す"""
    gr = mat('#3f4a45', .5, .4); out = {}; r = np.random.default_rng(seed); wd = mat('#6b4a33', .6)
    for x in xs:
        [box((x + e, y, .56), (.07, .09, 1.12), gr, parent) for e in (-1, 1)]; box((x, y, 1.15), (2.02, .15, .07), wd, parent, .02); box((x, y, .06), (2, .06, .05), gr, parent); E = empty(parent); E.location = (x, y, 0); out[x] = E
        if kind == 'mesh':
            w = mat('#8b948f', .4, .7); [box((0, 0, z), (1.92, .012, .012), w, E) for z in np.arange(.14, 1.1, .12)]; [box((e, 0, .6), (.012, .012, 1.0), w, E) for e in np.arange(-.9, .95, .15)]
            if n: a = r.uniform(-.9, .9, n); b = r.beta(1.5, 1.2, n) * .92 + .18; d = (np.abs(r.normal(0, .06, n)) + .03) * bulge * np.where(r.random(n) < .5, 1, -1); locks(list(zip(a, d, b)), .135, seed + int(x * 7) % 97, E)
        elif kind == 'glass': glass(E)
    return out
def glass(E):
    g = alpha('#bfe6f5', .22, .02); box((0, 0, .6), (1.86, .03, .98), g, E); e = mat('#e9fbff', .1, 0, .5); [box((0, 0, z), (1.86, .034, .014), e, E) for z in (.12, 1.08)]; [box((x, 0, .6), (.014, .034, .98), e, E) for x in (-.93, .93)]; return E
def paris(mode='day', bridge=True, tower=(-13, 88), k=1.0):
    """セーヌ川の上の歩く橋。手すりは y=0、川の向こう（+y）にパリの街と塔。人は手前（-y）にいる"""
    S = {'day': ('#dfeaf5', '#6fa9dd', 1.0, '#7fa6b4'), 'eve': ('#ffc79a', '#8f7fc0', .9, '#b98f94'), 'night': ('#26305e', '#0a0e24', .7, '#1c2850')}[mode]; sky(*S[:3]); fog = (S[0], 45, 190); wt = mat(S[3], .12, .15, fog=fog); W = terrain((260, 200), 220, lambda x, y: .1 * np.sin(x * 1.1 + .7 * np.sin(y * .9)) + .08 * np.sin(y * 1.7 + x * .3), wt, (0, 60, -5.2))
    st, rf, gn = mat('#e9dcc0', .9, fog=fog), mat('#66738c', .7, fog=fog), mat('#5d8a55', .95, fog=fog); wn = mat('#ffd894' if mode != 'day' else '#5a6a7c', .4, 0, 1.6 if mode != 'day' else 0, fog=fog); r = np.random.default_rng(3); box((0, 74, -4.2), (260, 16, 3.4), mat('#c9bfa8', .95, fog=fog))
    for x in np.arange(-70, 71, 6.5):
        h = r.uniform(7, 10); box((x, 74, h / 2 - 3), (6.3, 6, h), st); box((x, 74, h - 2.1), (6.1, 5, 1.9), rf, None, .3)
        for i in range(5): [box((x - 2.4 + i * 1.2, 70.95, z), (.55, .1, 1.1), wn) for z in np.arange(-1.6, h - 4.2, 2.0)]
        ball((x + 3, 67.5, -1.0), (2.2, 1.6, 1.9), gn, None, 14)
    if tower: eiffel(tower, 34, mat('#7a6350' if mode != 'night' else '#caa24a', .7, 0, 0 if mode != 'night' else .8, fog=fog))
    if bridge:
        wd = mat('#a9825c', .85); box((0, -2.3, -.08), (60, 4.8, .14), wd); dk = mat('#6d4f35', .9); [box((x, -2.3, -.005), (.03, 4.8, .012), dk) for x in np.arange(-15, 15, .5)]; box((0, 0, -.25), (60, .2, .3), mat('#3f4a45', .5, .4))
    if mode == 'day': light('SUN', (0, 0, 0), 3.4 * k, '#fff0d6', .04, None, (.5, .7, -.9))
    elif mode == 'eve': light('SUN', (0, 0, 0), 2.6 * k, '#ffb070', .06, None, (.55, -.8, -.45)); light('SUN', (0, 0, 0), .9 * k, '#c9b8ff', .3, None, (-.3, .8, -.6))
    return W
def eiffel(at, H, m):
    E = empty(); E.location = (*at, -3); w = lambda q: .5 * H * .42 * (1 - q) ** 1.9 + .012 * H
    for a in (1, -1):
        for b in (1, -1): tube([(a * w(q), b * w(q), q * H) for q in (0, .12, .25, .4, .6, .8, 1)], .016 * H, m, E)
    [box((0, 0, q * H), (2.25 * w(q),) * 2 + (.02 * H,), m, E) for q in (.2, .42, .82)]; tube([(-w(0) * .75, -w(.05), 0), (0, -w(.1), .3 * H), (w(0) * .75, -w(.05), 0)], .008 * H, m, E); box((0, 0, 1.03 * H), (.01 * H, .01 * H, .1 * H), m, E)
    for q in np.linspace(.05, .75, 13): box((0, -w(q), q * H), (2 * w(q), .006 * H, .005 * H), m, E); box((0, w(q), q * H), (2 * w(q), .006 * H, .005 * H), m, E)
    return E
SHE, HE = (SKIN2, '#3a1f1a', '#b84a66'), (SKIN, '#1d1512', '#33507f')
REST = {x: ((x * .4, -.14, .32), (x * .22, -.42, .36)) for x in (1, -1)}   # 手すりにひじをのせる
def pair(ya=math.pi, y=-.42, gap=.42, arms=REST):
    he = human(*HE, False, False, arms); she = human(*SHE, True, False, arms, '#2a3560'); he['root'].location = (-gap, y, .84); she['root'].location = (gap, y, .84); he['root'].rotation_euler = she['root'].rotation_euler = (0, 0, ya); return he, she
def hearts(n, box_, seed=5, s=(.05, .12)): r = np.random.default_rng(seed); m = mat('#ff3d64', .4, 0, .4); return [(heart(r.uniform(*s), m), *r.uniform((*box_[0], 0, 0), (*box_[1], 1, 6))) for _ in range(n)]
def rise(H, t, z0, h, v=.5):
    for o, x, y, z, p in H: a = (z + t * v) % 1; o.location = (x + .06 * math.sin(t * 3 + p), y, z0 + h * a); o.rotation_euler = (0, .2 * math.sin(t * 4 + p), .5 * math.sin(t * 2 + p))

def b01(T):   # 川のほうから：手すりをうめつくす南京錠。うしろでうれしそうなふたり
    paris('day', tower=None); R = rail((-4, -2, 0, 2, 4), n=250, bulge=1.7); he, she = pair(); smile(he, .08, .04); smile(she, .08, .045); light('AREA', (1.5, 3.5, 2.6), 240, '#fff2e0', 2, None, (0, 0, 1)); H = hearts(16, ((-1.3, -.6), (1.3, .1)))
    def u(t): j = .012 * math.sin(t * 70) * (t / T); [setattr(E, 'location', (x + j, .06 * (t / T) ** 2 * (x == 0), -.01 * (t / T))) for x, E in R.items()]; blink(she, .9); blink(he, .0); rise(H, t, 1.3, 1.6, .8); k = ease(t / T); look((mix(1.7, .35, k), mix(1.5, 3.3, k), mix(.55, .75, k)), (0, -.1, mix(.7, 1.12, k)), mix(26, 28, k), mix(-.12, .05, k))
    return u, 1

def b02(T):   # 手すりが、はずれて落ちる
    paris('day', tower=None); R = rail((-4, -2, 0, 2, 4), n=250, bulge=1.7); up = {x: ((x * .5, -.12, .72), (x * .46, -.2, 1.15)) for x in (1, -1)}; he, she = pair(arms=up, y=-.75); talk(he, .9, 1.1); talk(she, .85, 1); brows(he, .06, .3); brows(she, .06, .3); light('AREA', (1.5, 3.5, 2.6), 240, '#fff2e0', 2, None, (0, 0, 1)); E = R[0]; r = np.random.default_rng(2); L = [(biglock(LC[i % 6]), r.uniform(-.9, .9), r.uniform(.4, 2.2), r.uniform(.6, 2.6), r.uniform(-9, 9)) for i in range(14)]; [setattr(l['root'], 'scale', (.13,) * 3) for l, *_ in L]; hit = T * .42
    def u(t):
        q = max(0, t - hit); a = min(1.75, 9 * q * q) if q else .1 * t / hit + .02 * math.sin(t * 60); E.rotation_euler = (-a, 0, 0); E.location = (0, .05 + .8 * q, -max(0, q - .3) ** 2 * 11)
        for l, x, vy, vz, w in L: o = l['root']; o.location = (x + x * q, .1 + vy * q, .8 + vz * q - 4.9 * q * q); o.rotation_euler = (w * q, w * .7 * q, w * .4 * q); [setattr(c, 'hide_render', q <= 0) for c in o.children_recursive]
        for D, s in ((he, 1), (she, -1)): gaze(D, 0, -.012 if q else 0); D['root'].location.y = -.75 - .25 * ease(q / .2); D['up'].rotation_euler = (.12 * ease(q / .3), 0, .05 * math.sin(t * 24) * (q > 0))
        k = ease(t / T); look((mix(.9, -.5, k), mix(3.0, 3.9, k), mix(.75, 1.3, k)), (0, -.1, mix(1.05, .85, k)), 26, mix(.08, -.06, k))
    return u, 1

def b03(T):   # パリの、ポンデザール橋：川の上から
    paris('eve', False, (9, 88)); dk = mat('#3f4a45', .5, .4); box((0, 9, -.2), (90, 4.2, .4), dk); box((0, 9, .06), (90, 4.0, .1), mat('#a9825c', .85)); rl = mat('#caa53a', .35, .6)
    for y in (7, 11): box((0, y, 1.0), (90, .1, .08), dk); box((0, y, .55), (90, .1, .7), rl); [box((x, y, .5), (.1, .14, 1.0), dk) for x in np.arange(-45, 46, 2)]
    pts = np.random.default_rng(4); locks([(pts.uniform(-22, 22), 6.9, pts.uniform(.3, .95)) for _ in range(900)], .28, 3)
    for c in range(-3, 4):
        x0 = c * 11; box((x0 + 5.5, 9, -3.6), (1.1, 4.6, 5), mat('#d8c9a8', .9), None, .15)
        for y in (7.2, 9, 10.8): tube([(x0 - 5 + 10 * q, y, -.4 - 3.4 * (2 * q - 1) ** 2) for q in np.linspace(0, 1, 9)], .12, dk)
    P = []; r = np.random.default_rng(8)
    for i in range(12): m = mat(['#e2574c', '#f2b83a', '#3f8f6d', '#4a78c8', '#f4efe4'][i % 5], .85); E = empty(); lathe([(0, .16, 0), (.8, .27, 0), (1.35, .12, 0)], m, E, 14, axis='z'); ball((0, 0, 1.6), .24, mat('#dca27e', .7), E, 14); P.append((E, r.uniform(-14, 14), r.uniform(7.8, 10.2), r.choice((-1, 1)) * .9))
    BT = empty(); hl = mat('#f4f4ee', .6); lathe([(-3.2, .1, 0), (-2.4, 1.0, 0), (2.6, 1.1, 0), (3.2, .9, 0)], hl, BT, 20, sq=.7, axis='x'); box((.3, 0, 1.0), (4.2, 1.5, .8), mat('#4a78c8', .4), BT, .15)
    def u(t):
        for E, x, y, v in P: E.location = (x + v * t, y, .1 + .05 * abs(math.sin(t * 9 + x)))
        BT.location = (mix(-5, 1.5, t / T), 1.5, -4.7 + .06 * math.sin(t * 4)); k = 1 - (1 - min(1, t / T)) ** 2; look((mix(-7, -3, k), mix(-14, -17, k), mix(-1.5, 2.6, k)), (mix(0, 2, k), 9, mix(1.5, 3.6, k)), mix(24, 26, k), mix(-.06, .03, k))
    return u, 2

def b04(T):   # いいところ：ハートの錠を、金網にかちっとかける
    paris('day', False, (6, 88)); rail((-2, 2), n=70, seed=5); rail((0,), n=0); q_ = np.random.default_rng(5); locks([(x, d, z) for x, d, z in zip(q_.uniform(-.92, .92, 110), q_.choice((-.05, .06), 110), q_.uniform(.2, 1.06, 110)) if abs(x) > .36], .135, 5); L = biglock('#e8b22c', None, 'heart'); L['root'].scale = (.34,) * 3; light('AREA', (-1.4, -2.4, 2.0), 90, '#fff4e4', 1, None, (0, 0, .7)); hand = empty(); sk = mat(SKIN, .55); ball((.13, -.02, -.12), (.07, .08, .06), sk, hand, 18); ball((-.13, -.02, -.12), (.07, .08, .06), sk, hand, 18); [limb_(hand, (x * .16, -.06, -.14), (x * .42, -.5, -.42), .055, sk) for x in (1, -1)]; hit = T * .5; sp = mat('#fff2b0', .5, 0, 5); SP = [ball((0, 0, 0), .014, sp, None, 8) for _ in range(12)]
    def u(t):
        k = ease(t / (hit * .7)); c = ease((t - hit * .8) / (hit * .2)); q = t - hit; L['root'].location = (0, mix(-.9, -.075, k), mix(.45, .74, k) - .02 * hit_(q, 14)); L['root'].rotation_euler = (0, .12 * math.sin(max(0, q) * 16) * math.exp(-max(0, q) * 4), mix(.5, 0, k)); L['bow'].location.z = .22 * (1 - c); hand.location = (0, mix(-.95, -.14, k) - .8 * ease((q - .12) / .3), mix(.32, .6, k) - .25 * ease((q - .12) / .3))
        for i, o in enumerate(SP): a = i * math.pi / 6; o.hide_render = not 0 < q < .4; o.location = (math.cos(a) * (.2 + q * .9), -.16, .6 + math.sin(a) * (.2 + q * .9))
        p, l = zoom(t, T, (-.5, -2.0, .95), (.1, -1.15, .68), 28, 30); look(p, (0, 0, mix(.66, .64, k)), l, mix(-.06, .04, t / T))
    return u, 2
def hit_(q, k): return math.exp(-q * k) if q > 0 else 0

def b05(T):   # 鍵を川に投げる：鍵がカメラへ飛んでくる
    paris('day', tower=None); rail((-4, -2, 0, 2, 4), n=60, seed=8); he = human(*HE, False, False, {-1: ((-.45, .05, .35), (-.42, -.1, .1)), 1: ((.5, -.18, .8), (.42, -.48, 1.12))}); she = human(*SHE, True, False, {x: ((x * .5, -.08, .75), (x * .4, -.2, 1.15)) for x in (1, -1)}, '#2a3560'); he['root'].location = (-.4, -.5, .84); she['root'].location = (.45, -.45, .84); [setattr(D['root'], 'rotation_euler', (0, 0, math.pi)) for D in (he, she)]; smile(he, .08, .04); smile(she, .085, .05); K = goldkey(.34); light('AREA', (1.5, 3.5, 2.6), 240, '#fff2e0', 2, None, (0, 0, 1.2)); t0 = T * .2
    def u(t): q = max(0, t - t0) / (T - t0); he['up'].rotation_euler = (mix(-.35, .4, ease((t - t0 * .4) / (t0 * .9))), 0, 0); she['root'].location.z = .84 + .07 * abs(math.sin(t * 9)); g = ease(t / T) * .1; K.location = (mix(-.75, .12, q), mix(-.1, 2.75, q), mix(1.95, 1.38, q) + 1.0 * q * (1 - q)); K.rotation_euler = (t * 13, 0, .5 + t * 3); [setattr(o, 'hide_render', q <= 0) for o in K.children_recursive]; look((.1, 3.3 + g, 1.25), (mix(-.15, 0, q), 0, 1.4), 25, mix(.1, -.06, q))
    return u, 1

def b06(T):   # 愛を誓えること：夕日のパリで、手をつなぐ
    paris('eve', tower=(2, 88)); rail((-6, -4, -2, 0, 2, 4, 6), n=90, seed=9); A = lambda s: {s: ((s * .38, -.2, .4), (s * .12, -.46, .42)), -s: ((-s * .38, -.2, .4), (-s * .12, -.46, .36))}; he = human(*HE, False, False, A(1)); she = human(*SHE, True, False, A(-1), '#2a3560'); he['root'].location = (-.5, -.9, .84); she['root'].location = (.5, -.9, .84); he['root'].rotation_euler = (0, 0, math.pi / 2 - .35); she['root'].rotation_euler = (0, 0, -math.pi / 2 + .35); [smile(D, .08, .045) for D in (he, she)]; light('AREA', (-1, -4, 2.6), 170, '#ffd9b8', 2, None, (0, -.9, 1.3)); H = hearts(26, ((-1.4, -.9), (1.4, -.2)), 6, (.05, .15))
    def u(t): rise(H, t, .7, 2.6, .7); blink(she, .85); blink(he, .85 if t > T * .3 else 0); k = ease(t / T); look((mix(.7, -.2, k), mix(-4.6, -4.0, k), mix(.9, 1.25, k)), (0, -.5, mix(1.7, 1.6, k)), 27, .04)
    return u, 1

def b07(T):   # きついところ：みるみるふえる
    paris('day', tower=(-9, 88)); XS = (-6, -4, -2, 0, 2, 4, 6, 8, 10); rail(XS, n=0); G = []
    for g in range(9): r = np.random.default_rng(20 + g); n = 190; x = r.uniform(-6.9, 10.9, n); side = np.where(r.random(n) < .75, -1, 1); d = side * (.04 + .035 * g * r.random(n)); z = .2 + r.beta(1.5, 1.2, n) * .9; G.append(locks(list(zip(x, d, z)), .15 + .006 * g, 40 + g))
    light('AREA', (-3, -4, 3), 200, '#fff2e0', 2, None, (0, 0, .8))
    def u(t):
        for i, g in enumerate(G): k = (t / T - i / 10.5) * 9; on = k > 0; [(setattr(o, 'hide_render', not on), setattr(o, 'location', (0, -.12 * max(0, 1 - k), 0))) for o in g]
        k = t / T; look((mix(-3.4, -2.5, k), mix(-1.25, -1.6, k), mix(.8, .95, k)), (mix(-.8, .3, k), 0, .52), 23, mix(.08, -.03, k))
    return u, 1

def b08(T):   # みんなも、誓うこと：川の中に、鍵の雨。あのフグに当たる
    P_.sea(.95, '#1f7a86'); F = P_.Floor(20, 260, ('#1f7a86', 5, 28), 0.); f = P_.fish(); M = P_.motes(40, ((-2, -2, 0), (2, 3, 3)), 2, .02); light('AREA', (-1.4, -2.4, 2.4), 90, '#e8fff8', 1.5, None, (0, 0, .8)); r = np.random.default_rng(3); K = [(goldkey(r.uniform(.28, .42)), r.uniform(-1.7, 1.7), r.uniform(-.7, 2.4), r.uniform(0, 1), r.uniform(-7, 7)) for _ in range(24)]; k0 = goldkey(.42); hit = T * .42; bed = [goldkey(.3) for _ in range(26)]
    for o in bed: o.location = (r.uniform(-1.6, 1.6), r.uniform(-1.2, 2.2), .12); o.rotation_euler = (math.pi / 2, r.uniform(0, 6), r.uniform(0, 6))
    def u(t):
        F.w.default_value = t; q = t - hit; f['root'].location = (0, 0, .82 - .16 * hit_(q, 6) + .02 * math.sin(t * 6)); f['root'].rotation_euler = (.1, .12 * math.sin(max(0, q) * 20) * math.exp(-max(0, q) * 5), .2); P_.swim(f, t, 7); P_.eyes(f, 0, .02 if q < 0 else 0, .1 if q < 0 else .6); P_.fbrow(f, .03, .3 if q < 0 else -.3); P_.drift(M, t)
        for o, x, y, p, w in K: a = (p + t * .85) % 1; o.location = (x, y, 3.0 - 3.0 * a); o.rotation_euler = (w * t * .5, w * t * .4, p * 6)
        k0.location = (.02, -.12, mix(3.0, 1.3, min(1, t / hit))) if q < 0 else (.02 + .75 * q, -.15 - .4 * q, 1.3 + 1.1 * q - 4.2 * q * q); k0.rotation_euler = (0, t * 9, .3); p, l = zoom(t, T, (.3, -3.0, .9), (.1, -2.3, .85), 27, 28); look(p, (0, 0, .98), l, .05)
    return u, 1

def heap(n, R, h, seed=1, s=.3): r = np.random.default_rng(seed); a, d = r.uniform(0, 6.3, n), R * np.sqrt(r.random(n)); return [(d_ * math.cos(a_), d_ * math.sin(a_), .1 + h * (1 - d_ / R) * r.random() ** .4) for a_, d_ in zip(a, d)]
def b09(T):   # およそ45トン：大きなはかりに、錠の山
    sky('#cfe0f2', '#7fb0e6', 1.0); box((0, 7, 4), (60, .1, 30), mat('#8fb4dc', .95)); box((0, 0, -.05), (60, 30, .1), mat('#7f9ec4', .9)); S = empty(); y = mat('#f0b429', .5); box((0, 0, .22), (5.0, 3.6, .2), mat('#39424f', .5, .4), S, .05); [box((x, -1.82, .22), (.3, .03, .16), y, S) for x in np.arange(-2.3, 2.4, .6)]; box((0, 0, .06), (4.2, 3.0, .14), mat('#23292f', .6)); L = []
    for i in range(5): E = empty(S); locks(heap(210, 2.0 - .28 * i, .55, 11 + i), .34, 60 + i, E, flat=False); L.append(E)
    w = runner(); helmet(w); w['root'].location = (1.55, -2.3, .84); w['root'].rotation_euler = (0, 0, .5); talk(w, .7, 1); brows(w, .05, .3); light('SUN', (0, 0, 0), 3.0, '#fff2dc', .06, None, (.5, .8, -1)); light('AREA', (-3, -6, 5), 420, '#ffffff', 3, None, (0, 0, 1.4)); D0 = [.04 + (T * .62) * i / 5 for i in range(5)]
    def u(t):
        s = 0
        for i, E in enumerate(L): k = min(1, max(0, (t - D0[i]) / .2)); E.location = (0, 0, .3 + i * .42 + 5.5 * (1 - k * k)); [setattr(o, 'hide_render', t < D0[i]) for o in E.children]; s += hit_(t - D0[i] - .2, 9)
        S.location.z = -.05 * s; w['root'].location.z = .84 + .14 * min(1, s); w['head'].rotation_euler = (-.3 * ease(t / (T * .6)), 0, -.75); k = ease(t / T); look((mix(-1.4, -.3, k), mix(-6.0, -7.4, k), mix(.7, 1.4, k)), (.25, 0, mix(.8, 1.2, k)), 26, mix(.06, -.03, k))
    return u, 1

def elephant(parent=None):
    P = empty(parent); g, d, k = mat('#8f98a6', .85), mat('#7b8492', .85), mat('#16181d', .3); lathe([(-1.0, .3, 0), (-.8, .72, 0), (-.2, .95, 0), (.5, .92, 0), (.95, .55, 0), (1.05, .15, 0)], g, P, 28, axis='x').rotation_euler = (0, 0, math.pi / 2); P.children[-1].location = (0, .1, 1.5)
    [lathe([(0, .27, 0), (.1, .25, 0), (1.2, .28, 0)], g, P, 18, axis='z').__setattr__('location', (x * .45, y, 0)) for x in (1, -1) for y in (-.5, .75)]; H = empty(P); H.location = (0, -1.05, 2.05); ball((0, 0, 0), (.6, .58, .62), g, H, 28); T_ = tube([(0, -.45, -.1), (0, -.75, -.4), (0, -.78, -.95), (0, -.8, -1.3), (0, -1.05, -1.4)], .15, g, H)
    for x in (1, -1): e = ball((x * .72, .15, .02), (.5, .07, .58), d, H, 24); e.rotation_euler = (0, 0, -x * .45); ball((x * .28, -.5, .12), (.09, .06, .1), mat('#ffffff', .2), H, 16); ball((x * .28, -.56, .11), (.045, .025, .05), k, H, 12); tube([(x * .24, -.42, -.22), (x * .27, -.72, -.32), (x * .24, -.9, -.2)], .05, mat('#f6efdc', .4), H)
    return P, H
def b10(T):   # アフリカゾウなら、7頭ぶん：橋にのっていく
    paris('day', False, (-5, 88)); B = empty(); wd = mat('#a9825c', .85); dk = mat('#3f4a45', .5, .4); N = 24; SG = [(box((0, 0, 0), (.95, 3.6, .2), wd, B), box((0, -1.78, .55), (.95, .06, .06), dk, B), box((0, -1.78, .28), (.06, .06, .5), dk, B), -11.5 + i) for i in range(N)]; E = [elephant() for _ in range(7)]; X = [-1.15, 1.15, -3.45, 3.45, -1.15, 1.15, 0]; light('AREA', (-3, -10, 6), 900, '#fff4e4', 4, None, (0, 0, 1.4)); D0 = [.02 + T * .72 * i / 7 for i in range(7)]; Z = lambda x, n, w: -(.16 * n) * max(0, 1 - (x / 11) ** 2) + w
    def u(t):
        n = sum(ease((t - d - .14) / .12) for d in D0); w = -.12 * sum(hit_(t - d - .14, 9) * math.cos((t - d) * 40) for d in D0)
        for a, b, c, x in SG: a.location = b.location = c.location = (x, 0, Z(x, n, w * max(0, 1 - (x / 11) ** 2)))
        for i, (P, H) in enumerate(E):
            k = min(1, max(0, (t - D0[i]) / .14)); top = (i > 3) + (i > 5); P.location = (X[i], .2, Z(X[i], n, w) + .1 + 6 * (1 - k * k) + 2.5 * top); P.rotation_euler = (0, 0, (.35, -.25, .2, .4, -.4, 0, .1)[i]); H.rotation_euler = (.12 * math.sin(t * 9 + i), 0, .2 * math.sin(t * 5 + i * 2)); [setattr(o, 'hide_render', t < D0[i]) for o in P.children_recursive]
        k = ease(t / T); look((mix(-1.5, .6, k), mix(-9.0, -14.8, k), mix(1.2, 2.4, k)), (0, 0, mix(1.8, 2.3, k)), 26, mix(-.05, .03, k))
    return u, 1

def crew(x, y, yaw, arms='down'): w = human(SKIN, '#1d1512', '#e8762c', False, False, arms, '#2a3560'); helmet(w); w['root'].location = (x, y, .84); w['root'].rotation_euler = (0, 0, yaw); v = mat('#f7f2c0', .6, 0, .3); lathe([(.3, .29, 0), (.36, .295, 0)], v, w['up'], 28, axis='z').scale = (1, .82, 1); return w
def b11(T):   # 金網ごと外す：つり上げられる区画
    paris('day', tower=(-10, 88)); R = rail((-6, -4, -2, 0, 2, 4, 6), n=230, seed=12, bulge=1.5); E = R[0]; up = {x: ((x * .5, -.2, .75), (x * .44, -.4, 1.1)) for x in (1, -1)}; a, b = crew(-1.5, -.85, 2.5, up), crew(1.55, -.8, -2.4, up); cb = mat('#22262b', .5); C = [tube([(x, 0, 1.1), (x * .5, 0, 2.3), (0, 0, 3.2)], .025, cb, E) for x in (-.9, .9)]; box((0, 0, 8.2), (.06, .06, 10), cb, E); ball((0, 0, 3.25), .13, mat('#f0b429', .4), E, 16); light('AREA', (-2.5, -4.5, 3.4), 260, '#fff2e0', 2, None, (0, 0, 1.2)); r = np.random.default_rng(6); L = [(biglock(LC[i % 6]), r.uniform(-.8, .8), r.uniform(.25, 1)) for i in range(9)]; [setattr(l['root'], 'scale', (.13,) * 3) for l, *_ in L]; t0 = T * .3
    def u(t):
        q = max(0, t - t0); z = 1.9 * ease(q / (T - t0) * .95) + (.03 * math.sin(t * 60) if t < t0 else 0); E.location = (0, -.12 * ease(q / .4), z); E.rotation_euler = (.05 * math.sin(q * 5), 0, .16 * math.sin(q * 3.2))
        for l, x, p in L: o = l['root']; v = max(0, q - p * .7); o.location = (x, -.1, z + .4 - 4.9 * v * v if v > 0 else -9); o.rotation_euler = (v * 6, v * 4, 0)
        for w, s in ((a, 1), (b, -1)): w['head'].rotation_euler = (-.35 * ease(q / .5), 0, 0); w['up'].rotation_euler = (0, .05 * math.sin(t * 14), 0)
        k = ease(t / T); look((mix(-1.2, .5, k), mix(-4.2, -5.7, k), mix(.8, .9, k)), (0, 0, mix(.95, 1.6, k)), 25, mix(-.05, .04, k))
    return u, 1

def b12(T):   # 透明な板が、つぎつぎにはまる
    paris('day', tower=(3, 88)); XS = (-4, -2, 0, 2, 4); R = rail(XS, None); [glass(E) for E in R.values()]; gl = alpha('#ffffff', .5); S = [box((0, -.02, .6), (.16, .01, .9), gl, E) for E in R.values()]; w = crew(.35, -.7, -.35, {x: ((x * .46, -.12, .3), (x * .3, -.34, .62)) for x in (1, -1)}); smile(w, .08, .04); light('AREA', (-2.5, -4.5, 3.4), 260, '#fff2e0', 2, None, (0, 0, .8)); D0 = [.05 + T * .13 * i for i in range(5)]
    def u(t):
        w = 0
        for i, E in enumerate(R.values()): k = min(1, max(0, (t - D0[i]) / .14)); E.location.z = 2.6 * (1 - k * k); w += hit_(t - D0[i] - .14, 14); q = (t - D0[i] - .18) / .4; S[i].location = (mix(-.8, .8, q), 0, 0); S[i].hide_render = not 0 < q < 1; [setattr(o, 'hide_render', t < D0[i]) for o in E.children if o != S[i]]
        k = ease(t / T); look((mix(-3.6, -1.2, k), mix(-2.6, -3.9, k), mix(1.1, 1.2, k) - .015 * w), (mix(-1.4, 0, k), 0, .85), 25, mix(.08, -.03, k))
    return u, 1

def b13(T):   # 何も掛けられません：板ごしの顔と、すべり落ちる錠
    paris('day', tower=None); rail((-4, -2, 0, 2, 4), 'glass'); he = human(*HE, False, False, {x: ((x * .48, -.2, .5), (x * .3, -.36, .22)) for x in (1, -1)}); he['root'].location = (0, -.47, .5); he['root'].rotation_euler = (0, 0, math.pi); talk(he, .35, 1.2); brows(he, .05, .4); L = biglock('#e8b22c', None, 'heart'); L['root'].scale = (.3,) * 3; light('AREA', (1.2, 3.2, 2.4), 170, '#fff2e0', 2, None, (0, 0, .9))
    def u(t):
        q = t / T; n = q * 2.0 % 1; dn = max(0, (n - .3) / .7); L['root'].location = (.12, .1, .92 - (.78 * dn ** 2 if q < .5 else .9 * dn ** 2)); L['root'].rotation_euler = (0, .5 * dn, math.pi); gaze(he, -.008, .015 - .035 * dn); he['head'].rotation_euler = (.12 + .25 * dn, 0, .04 * math.sin(t * 6)); he['root'].location.z = .52 - .06 * dn; p, l = zoom(t, T, (-.5, 2.7, 1.0), (-.12, 2.1, .95), 27, 28); look(p, (0, -.1, .98), l, mix(.05, -.04, q))
    return u, 1

def b14(T):   # 残したい気持ちは、分かります：うしろ姿と夕日
    paris('eve', tower=(4, 88)); rail((-6, -4, -2, 0, 2, 4, 6), 'glass'); he, she = pair(gap=.3, y=-.4); light('AREA', (-2, -4, 3), 60, '#ffcfa8', 2, None, (0, -.4, 1.2)); ball((-9, 86, 6.5), 3.0, mat('#fff0c0', .5, 0, 5), None, 32)
    def u(t): k = ease(t / T); she['up'].rotation_euler = (0, .16 * ease((t - .4) / 1.0), 0); she['head'].rotation_euler = (0, .22 * ease((t - .4) / 1.0), 0); he['head'].rotation_euler = (0, -.12 * ease((t - .9) / .8), 0); look((mix(-.6, .1, k), mix(-3.6, -4.6, k), mix(1.35, 1.6, k)), (0, 0, mix(1.55, 1.75, k)), 27, .0)
    return u, 2

def b15(T):   # 彼女が、こちらを向く
    paris('eve', tower=None); rail((-4, -2, 0, 2, 4), 'glass'); he, she = pair(gap=.36, y=-.42); light('AREA', (1.4, 3.2, 2.5), 130, '#ffc9a0', 1.6, None, (0, -.4, 1.5)); smile(he, .08, .04)
    def u(t): k = ease((t - .5) / .4); she['head'].rotation_euler = (0, 0, -.75 * k); gaze(she, -.018 * k, 0); talk(she, .1 + .4 * abs(math.sin(t * 11)) * (t < .35 or t > .6), .85); brows(she, .02, -.12 * k); he['head'].rotation_euler = (0, 0, .35 * ease((t - 1.1) / .3)); gaze(he, .02 * ease((t - 1.0) / .15), .0); brows(he, .045 * ease((t - 1.1) / .2), .15); z = ease(t / T); look((mix(-.5, .05, z), mix(2.9, 2.3, z), mix(1.5, 1.72, z)), (0, -.3, mix(1.55, 1.7, z)), 28, mix(-.05, .04, z))
    return u, 2

def b16(T):   # 「いつだっけ？」：魚眼で、画面いっぱい
    sky('#7a0f1e', '#2a0410', 1); box((0, 3.5, 2), (30, .1, 40), mat('#a3182c', .9, 0, .25)); she = human(*SHE, True, False, 'cross', '#2a3560'); she['root'].location = (0, 0, .84); light('AREA', (.8, -1.8, 2.4), 60, '#ffd6c0', 1, None, (0, 0, 1.85)); light('AREA', (0, 1.6, 2.8), 170, '#ff3040', 1.4, None, (0, 0, 1.8))
    def u(t): talk(she, .55 * abs(math.sin(t * 13)) if t < .6 else 0, .8); she['head'].rotation_euler = (.05, -.16 * ease(t / .4), 0); gaze(she, 0, 0); brows(she, 0, -.34); p, l = zoom(t, T, (0, -2.2, 1.95), (-.02, -.76, 1.9), 32, 17, .3); look(p, (0, 0, 1.86), l, -.1 * ease(t / .4))
    return u, 2

def b17(T):   # 答えられない：頭のまわりを、？の札が回る
    sky('#1d2340', '#070a18', .6); box((0, 3, 1.5), (14, .1, 9), mat('#2a3362', .9)); he = human(*HE, False, False, {x: ((x * .44, -.1, .42), (x * .24, -.34, .82)) for x in (1, -1)}); he['root'].location = (0, 0, .84); talk(he, .3, 1.3); brows(he, .055, .42); light('AREA', (-1.2, -2.2, 2.7), 90, '#ffdcb8', 1, None, (0, 0, 1.8)); light('AREA', (1.4, 1.2, 2.4), 120, '#6f8dff', 1, None, (0, 0, 1.8)); m = mat('#ffd23c', .4, 0, .7); Q = [txt('?', .5, m, None, .04) for _ in range(6)]
    for d in he['drop']: d.hide_render = False
    def u(t):
        for i, o in enumerate(Q): a = i * 1.047 + t * 3.2; o.location = (.95 * math.cos(a), .75 * math.sin(a), 2.0 + .18 * math.sin(a * 2 + t * 4)); o.rotation_euler = (math.pi / 2, .2 * math.sin(t * 6 + i), 0)
        for i, d in enumerate(he['drop']): d.location.z = d['z'] - .2 * ((t * 2.4 + i * .33) % 1)
        gaze(he, .026 * math.sin(t * 15), .012); he['head'].rotation_euler = (0, 0, .05 * math.sin(t * 40)); p, l = zoom(t, T, (0, -3.2, 1.7), (.05, -2.1, 1.78), 27, 27); look(p, (0, 0, 1.78), l, .06)
    return u, 1

def b20(T):   # 橋の次に、ふたりの仲が壊れます：橋がまんなかで割れて、はなれていく
    paris('night', False, (0, 88)); H = []; wd, dk = mat('#a9825c', .85), mat('#3f4a45', .5, .4); zz = [(-.0, -2.4), (.22, -1.8), (-.18, -1.1), (.2, -.4), (-.12, .3), (.16, 1.0), (-.05, 1.6)]
    for s in (-1, 1):
        E = empty(); v = [(x, y, z) for z in (.0, -.3) for x, y in zz] + [(s * 14, y, z) for z in (.0, -.3) for _, y in zz]; n = len(zz); f = [(i, i + 1, 2 * n + i + 1, 2 * n + i) for i in range(n - 1)] + [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)] + [(0, 2 * n, 3 * n, n)]; mesh(v, f, wd, E, smooth=False); [box((s * (.6 + i * .5), -.4, .004), (.025, 4.0, .008), mat('#6d4f35', .9), E) for i in range(14)]; [box((s * (1.1 + 2 * i), 1.5, .56), (.07, .09, 1.12), dk, E) for i in range(6)]; box((s * 7.3, 1.5, 1.15), (12.4, .15, .07), dk, E); H.append(E)
    he = human(*HE, False, False, {-1: ((-.42, .02, .3), (-.4, -.1, .02)), 1: ((.42, -.22, .5), (.3, -.62, .55))}); she = human(*SHE, True, False, 'cross', '#2a3560'); he['root'].parent, she['root'].parent = H; he['root'].location = (-.85, -.4, .84); she['root'].location = (.85, -.4, .84); talk(he, .9, 1.1); brows(he, .06, .42); brows(she, .0, -.36); light('AREA', (-.8, -5.5, 4.0), 620, '#ffd9b0', 2.4, None, (0, -.4, .9)); light('SUN', (0, 0, 0), 1.1, '#9fb8ff', .1, None, (.6, .5, -1)); light('AREA', (0, 0, -3.5), 160, '#5a8cff', 2, None, (0, -.4, 1)); r = np.random.default_rng(7); ck = mat('#8a6a4a', .9); C = [(box((0, 0, 0), tuple(r.uniform(.05, .16, 3)), ck), *r.uniform((-.3, -2, -.9, .6), (.3, 1.4, .9, 2.6))) for _ in range(26)]; t0 = T * .3
    def u(t):
        q = max(0, t - t0); g = .5 * ease(q / .25) + .3 * q
        for E, s in zip(H, (-1, 1)): E.location = (s * g, 0, -.1 * ease(q / .2) + .02 * math.sin(t * 50) * hit_(q, 3)); E.rotation_euler = (0, s * -.1 * ease(q / .8), 0)
        for o, x, y, vx, vz in C: o.location = (x + vx * q, y, vz * q - 4.9 * q * q if q else -9); o.rotation_euler = (q * 7 * vx, q * 5, q * 4)
        he['root'].rotation_euler = (0, 0, math.pi / 2 - .5); he['up'].rotation_euler = (.25 * ease(q / .3), 0, 0); she['root'].rotation_euler = (0, 0, mix(-.9, 1.1, ease((t - t0 * .4) / .45))); k = ease(t / T); look((mix(.5, 0, k), mix(-4.2, -6.3, k), mix(1.2, 1.9, k)), (0, -.2, mix(1.35, 1.05, k)), 25, mix(.05, -.03, k))
    return u, 1

def b18(T):   # 地図に残せる：紙の地図に、ピンと写真
    sky('#fbe3e2', '#f2c4ce', 1.0); box((0, 0, -.12), (60, 60, .1), mat('#f2c4ce', .95)); box((0, 14, 6), (80, .1, 30), mat('#f2c4ce', .95, 0, .25)); M = empty(); sea_, ld, rv, wh = mat('#bfe0ee', .9), mat('#f3dfae', .9), mat('#4fa3dc', .8), mat('#ffffff', .85); gn = mat('#86bf74', .9); box((0, 0, 0), (5.4, 7.0, .05), wh, M, .02); box((0, 0, .03), (5.1, 6.7, .02), ld, M); tube([(-2.5, 1.7, .04), (-1.2, 1.2, .04), (-.2, .2, .04), (1.0, -.1, .04), (1.7, -1.3, .04), (2.5, -1.7, .04)], .16, rv, M); [ball((x, y, .035), (a, b, .02), gn, M, 28) for x, y, a, b in ((-1.5, -.9, .8, .55), (1.4, 1.9, .9, .6), (-.6, 2.7, .6, .35), (.6, -2.5, .9, .4))]; rd = mat('#ffffff', .9); [tube([(x0, y0, .045), ((x0 + x1) / 2 + .3, (y0 + y1) / 2, .045), (x1, y1, .045)], .035, rd, M) for x0, y0, x1, y1 in ((-2.5, -2.6, 2.4, .9), (-1.9, 3.2, -.6, -3.2), (2.2, 3.1, .7, -3.2), (-2.5, .2, 2.5, 2.6))]
    pk, nv = mat('#ff5a78', .3), mat('#16204F', .4); PH = [('#ffb36b', '#ff7f6b', '#ffe9a8'), ('#8fc4ee', '#5a8fd0', '#ffffff'), ('#f7a6b8', '#8a6bb8', '#ffe0c0')]; at = [(-1.15, -1.55), (.15, .75), (1.2, -.75), (-1.35, 1.95), (1.35, 2.35)]; P = []
    for i, (x, y) in enumerate(at):
        E = empty(); E.location = (x, y, 0); G = empty(E); m = pk if i != 1 else nv; ball((0, 0, .78), .24, m, G, 28); lathe([(.05, .015, 0), (.62, .17, 0)], m, G, 24, axis='z'); ball((0, -.2, .82), (.1, .07, .1), wh, G, 18)
        if i < 3: a, b, c = PH[i]; Q = empty(G); Q.location = (0, .05, 1.52); Q.rotation_euler = (-.35, 0, (.08, -.06, .1)[i]); box((0, 0, 0), (.94, .03, .94), wh, Q, .01); box((0, -.018, .06), (.82, .01, .7), mat(a, .8), Q); box((0, -.022, -.17), (.82, .01, .24), mat(b, .8), Q); ball((.12, -.022, .1), (.13, .012, .13), mat(c, .6, 0, .5), Q, 24)
        P.append((E, G))
    light('AREA', (-3, -5, 6), 520, '#fff6ee', 3, None, (0, 0, 0)); light('SUN', (0, 0, 0), 1.6, '#fff0dc', .08, None, (.5, .6, -1)); D0 = [.1 + T * .15 * i for i in range(5)]
    def u(t):
        for (E, G), d in zip(P, D0): k = min(1, max(0, (t - d) / .14)); q = t - d - .14; G.location.z = 4 * (1 - k * k); s = 1 - .3 * hit_(q, 12) * abs(math.cos(q * 30)); G.scale = (1 + (1 - s) * .5, 1 + (1 - s) * .5, s); [setattr(o, 'hide_render', t < d) for o in G.children_recursive]
        k = ease(t / T); look((mix(-1.3, .5, k), mix(-5.4, -5.6, k), mix(3.0, 5.2, k)), (mix(-.3, 0, k), mix(-.6, -.25, k), .4), 27, mix(-.06, .03, k))
    return u, 1

def b21(T):   # 重さは、ゼロ：てんびんで、錠の山と電話
    sky('#ffeec2', '#ffd27a', 1.0); box((0, 5, 2), (40, .1, 24), mat('#ffd98a', .95)); box((0, 0, -.03), (40, 16, .06), mat('#f7c767', .9)); nv = mat('#16204F', .5); lathe([(0, .42, 0), (1.2, .06, 0)], nv, None, 4, axis='z').rotation_euler = (0, 0, math.pi / 4); B = empty(); B.location = (0, 0, 1.22); box((0, 0, 0), (3.9, .9, .09), mat('#8a5a34', .6), B, .03); E = empty(B); E.location = (-1.3, 0, .04); locks(heap(230, .62, 1.0, 4), .24, 9, E, flat=False)
    F = empty(); box((0, 0, 0), (.62, .07, 1.24), mat('#10142c', .3), F, .08); box((0, -.037, 0), (.54, .01, 1.14), mat('#f2c4ce', .5, 0, .35), F, .03); pin = mat('#ff5a78', .3, 0, .2); ball((0, -.09, .14), (.13, .07, .13), pin, F, 24); lathe([(-.2, .006, 0), (.06, .1, 0)], pin, F, 20, axis='z').location = (0, -.09, 0); ball((0, -.15, .15), (.05, .03, .05), mat('#ffffff', .5), F, 16); wg = mat('#ffffff', .8); W = []
    for s in (1, -1): J = empty(F); J.location = (s * .31, .03, .15); [setattr(ball((s * (.2 + .13 * i), 0, .1 - .07 * i), (.2 - .02 * i, .035, .1), wg, J, 18), 'rotation_euler', (0, -s * (.5 - .3 * i), 0)) for i in range(3)]; W.append((J, s))
    light('AREA', (-1.5, -4, 4), 330, '#fff3dc', 2, None, (0, 0, 1.4)); light('SUN', (0, 0, 0), 1.6, '#ffe6c0', .1, None, (.5, .7, -1)); t0 = T * .3
    def u(t):
        q = t - t0; a = .42 * ease(q / .16) + (.09 * math.exp(-q * 5) * math.sin(q * 24) if q > .1 else 0); B.rotation_euler = (0, -a, 0); E.location.z = .04 + (3.4 * (1 - min(1, t / t0) ** 2)); z = 1.22 + 1.3 * math.sin(a); f = max(0, q - .12); F.location = (1.3 + .05 * math.sin(t * 3), 0, max(z + .7, 1.95) + .55 * (1 - math.exp(-f * 4)) + .05 * math.sin(t * 6)); F.rotation_euler = (0, .08 * math.sin(t * 4), -.25)
        for J, s in W: J.rotation_euler = (0, s * .5 * math.sin(t * 26), 0)
        k = ease(t / T); look((mix(.6, .1, k), mix(-6.0, -6.9, k), 1.9), (0, 0, mix(1.7, 2.0, k)), 27, mix(.04, -.03, k))
    return u, 1

def b19(T):   # 記念日の朝：透明な板の橋で、花束
    paris('day', tower=(-3, 88)); rail((-6, -4, -2, 0, 2, 4, 6), 'glass'); r = np.random.default_rng(6); she = human(*SHE, True, False, 'cross', '#2a3560'); she['root'].location = (.5, -.85, .84); she['root'].rotation_euler = (0, 0, -.45); he = human(*HE, False, False, {1: ((.32, -.22, .36), (.1, -.4, .24)), -1: ((-.34, -.1, .3), (-.06, -.4, .26))}); he['root'].location = (-.5, -.95, .84); he['root'].rotation_euler = (0, 0, .55); smile(she, .08, .045); smile(he, .08, .04); B = empty(he['up']); B.location = (.03, -.44, .38); B.rotation_euler = (-.25, 0, 0); lathe([(-.24, .035, 0), (.1, .16, 0)], mat('#fff6ea', .8), B, 28, axis='z')
    for i in range(24): a = i * 2.4; d = .16 * math.sqrt(i / 24); ball((d * math.cos(a), d * math.sin(a), .14 + .07 * (1 - i / 24)), .052, mat(['#ff5470', '#ff9a3c', '#ffffff', '#ffd23c', '#8d6bff'][i % 5], .7), B, 14)
    light('AREA', (-1.4, -5, 3), 230, '#fff6ee', 2, None, (0, -.9, 1.3)); H = hearts(16, ((-1.3, -.8), (1.3, .0)))
    def u(t): rise(H, t, .6, 2.0, .6); she['root'].location.z = .84 + .06 * abs(math.sin(t * 9)); blink(she, .9 if t > .45 else 0); gaze(he, .014, 0); brows(he, .03, .1); brows(she, .035, .12); k = ease(t / T); look((mix(.6, .0, k), mix(-5.0, -4.4, k), mix(1.2, 1.4, k)), (0, -.6, mix(1.65, 1.6, k)), 28, mix(.05, -.02, k))
    return u, 1

if __name__ == '__main__': road.main(globals())
