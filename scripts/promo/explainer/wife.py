# 妻運び世界大会の動画（日本語）の3D。せりふの一言ごとに1カット（w01〜w20）。人・夜道・カレンダーなどは road.py の部品を使う
# 使い方：wife.py <書き出すフォルダ> <plan.json> <w01,w02… か all> [コマ番号,…（見本）]
import road
from road import *
from mathutils import Euler

PCT = True   # 見本のコマは、長さの何%かで指定する
SHE = ('#e8b394', '#3a1f1a', '#d9486a')
def runner(z=.84):
    he = human(SKIN, '#1d1512', '#2f6fd0', False, 'rig', {x: ((x * .4, -.12, .3), (x * .17, -.4, .42)) for x in (1, -1)}, '#1c2340'); U = he['up']; w = mat('#ffffff', .8); box((0, -.2, .36), (.26, .02, .2), w, U, .01); n = txt('7', .17, mat('#16204F', .8), U, .003); n.rotation_euler = (math.pi / 2, 0, 0); n.location = (0, -.215, .36); he['root'].location = (0, 0, z); return he
def girl(pos, yaw): she = human(SKIN2, '#3a1f1a', '#b84a66', True, False, 'cross', '#2a3560'); she['root'].location = pos; she['root'].rotation_euler = (0, 0, yaw); return she
def helmet(D): h = D['head']; ball((0, .06, .17), (.345, .35, .27), mat('#ffcf2e', .25), h, 36); lathe([(.1, (.35, .36), 0), (.13, (.355, .365), 0)], mat('#16204F', .4), h, 36, axis='z').location = (0, .06, 0)
def carry(he, tilt=-.32, hat=True, hug=True):
    """さかさまのかつぎ方：彼女の足を彼の肩から前へ出し、頭は彼の背中の下へ"""
    e = Euler((tilt, math.pi, 0)); q = e.to_matrix().inverted(); at = Vector((0, .33, .72)); L = lambda p: tuple(q @ (Vector(p) - at))
    legs = {x: (L((-x * .2, -.13, .78)), L((-x * .15, -.45, .4))) for x in (1, -1)}; arms = {x: (L((-x * .42, .3, .12)), L((-x * .29, -.02, .1))) for x in (1, -1)} if hug else {x: (L((-x * .42, .5, -.05)), L((-x * .5, .62, -.4))) for x in (1, -1)}
    she = human(*SHE, True, legs, arms, '#2a2f42'); R = she['root']; R.parent = he['up']; R.location = at; R.rotation_euler = e
    if hat: helmet(she)
    return she
def run(D, t, f=2.6, a=1.0, lean=.16):
    p = 2 * math.pi * f * t; D['root'].location.z = .82 + .07 * abs(math.cos(p)) * a; D['up'].rotation_euler = (lean, 0, .06 * math.sin(p) * a)
    for s, J, K in zip((0, math.pi), D['hip'], D['knee']): J.rotation_euler = (-.3 * a - .8 * a * math.sin(p + s), 0, 0); K.rotation_euler = (.2 * a + 1.25 * a * max(0, math.cos(p + s)) , 0, 0)
def flap(she, t, k=1.0): she['head'].rotation_euler = (.12 * math.sin(t * 17) * k, .1 * math.sin(t * 11) * k, .06 * math.sin(t * 13) * k)

def flag(p, s=1.0, yaw=0):
    P = empty(); P.location = p; P.rotation_euler = (0, 0, yaw); P.scale = (s,) * 3; w, b = mat('#ffffff', .8), mat('#1c4fa8', .8); tube([(0, 0, 0), (0, 0, 2.6)], .025, mat('#e8e4da', .5), P); box((.62, 0, 2.2), (1.2, .012, .74), w, P); box((.44, 0, 2.2), (.2, .02, .74), b, P); box((.62, 0, 2.2), (1.2, .02, .2), b, P); return P
def crowd(xs, ys, seed=1):
    """柵のむこうで手をあげる見物の人（同じ形を何度も使う）"""
    r = np.random.default_rng(seed); sk = mat('#dca27e', .7); T = []; F = []
    for c in ('#e2574c', '#f2b83a', '#3f8f6d', '#4a78c8', '#f4efe4', '#b45aa0'):
        P = empty(); a = lathe([(0, .2, 0), (.55, .26, 0), (.8, .1, 0)], mat(c, .85), P, 14, axis='z'); b = ball((0, 0, 1.02), .2, sk, P, 16); h = ball((0, .03, 1.09), (.21, .21, .18), mat(['#3a2418', '#c9a14e', '#1d1512'][len(T) % 3], .8), P, 16); g = [limb_(P, (x * .24, 0, .62), (x * .34, 0, 1.25), .06, sk) for x in (1, -1)]; T.append([a, b, h] + g); P.location = (0, 0, -50)
    for x in xs:
        for y in ys:
            k = T[r.integers(6)]; E_ = empty(); E_.location = (x + r.uniform(-.15, .15), y + r.uniform(-.2, .2), r.uniform(-.1, .1)); E_.rotation_euler = (0, 0, (math.pi / 2 if x > 0 else -math.pi / 2) + r.uniform(-.4, .4)); F.append((E_, E_.location.z, r.uniform(0, 6)))
            for o in k: c = o.copy(); bpy.context.scene.collection.objects.link(c); c.parent = E_
    return F
def limb_(P, a, b, r, m): a, b = Vector(a), Vector(b); o = lathe([(0, r, 0), ((b - a).length, r * .9, 0)], m, P, 10, axis='z'); o.location = a; o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler(); return o
def cheer(F, t):
    for o, z, p in F: o.location.z = z + .16 * abs(math.sin(t * 7 + p))
def arena(ys=(-10, 14), dense=.75, sides=(2.7, -2.7)):
    """夏のフィンランドの会場。砂の道が y にのびる（走る向きは -y）"""
    sky('#d5e9f5', '#4f9be0', 1.0); fog = ('#d5e9f5', 30, 120); box((0, 0, -.06), (200, 200, .1), mat('#6fae4e', .95, fog=fog)); box((0, 0, -.02), (3.6, 120, .06), mat('#e3c48c', .95, fog=fog)); wh = mat('#ffffff', .7)
    for x in (1.85, -1.85): box((x, 0, .0), (.1, 120, .05), wh)
    for x in sides: box((x, sum(ys) / 2, .55), (.06, ys[1] - ys[0], .5), mat('#1c4fa8' if x > 0 else '#ffffff', .7))
    F = crowd((3.3, 4.1, -3.3, -4.1), np.arange(ys[0], ys[1], dense)); g, g2, br = mat('#2f6b45', .95, fog=fog), mat('#3f7f50', .95, fog=fog), mat('#5a4030', .9); r = np.random.default_rng(9); M = []
    for m in (g, g2): M.append(lathe([(.6, 1.5, 0), (2.2, .75, 0), (2.21, 1.15, 0), (3.8, .5, 0), (3.81, .8, 0), (5.6, .02, 0)], m, None, 14, axis='z')); M[-1].location = (0, 0, -60)
    for i in range(70): o = M[i % 2].copy(); bpy.context.scene.collection.objects.link(o); s = r.uniform(.8, 1.7); o.scale = (s, s, s * 1.2); o.location = ((1 if i % 4 < 2 else -1) * r.uniform(7, 20), r.uniform(-40, 40), 0)
    [flag((x * 2.7, y, 0), 1, 0 if x > 0 else math.pi) for x in (1, -1) for y in np.arange(ys[0], ys[1], 4.5)]
    light('SUN', (0, 0, 0), 3.6, '#fff0d4', .03, None, (.5, .6, -1)); light('AREA', (0, -6, 4), 260, '#eef4ff', 4, None, (0, 0, 1)); return F
def mug(P, s=1.0):
    """泡のたったビール"""
    M = empty(P); M.scale = (s,) * 3; lathe([(0, .2, 0), (.5, .2, 0)], mat('#f0a21c', .15, 0, .35), M, 28, axis='z'); f = mat('#fffaf0', .9, 0, .2); [ball((.13 * math.cos(a), .13 * math.sin(a), .52), .1, f, M, 14) for a in np.arange(0, 6.2, 1.05)]; ball((0, 0, .56), .13, f, M, 14); g = mat('#d9e6ee', .1); tube([(.2, 0, .1), (.38, 0, .12), (.38, 0, .4), (.2, 0, .42)], .035, g, M); lathe([(-.02, .215, 0), (.03, .215, 0)], g, M, 28, axis='z'); return M
def crate(P=None):
    B = empty(P); y, d = mat('#ffb81f', .5), mat('#8a4d12', .5); box((0, 0, .17), (.8, .54, .34), y, B, .03); box((0, -.272, .17), (.34, .01, .12), mat('#fff6e0', .6), B)
    for i in range(4):
        for j in range(3): q = lathe([(.3, .055, 0), (.44, .055, 0), (.52, .025, 0), (.6, .025, 0)], d, B, 10, axis='z'); q.location = (-.28 + i * .187, -.17 + j * .17, 0); ball((-.28 + i * .187, -.17 + j * .17, .61), (.032, .032, .018), mat('#f2f2f2', .3), B, 8)
    return B

def w01(T):   # いきなり：さかさまの妻をかついだ人が、カメラへ走ってくる（カメラが手前の柵を通るので、そちらの柵は置かない）
    F = arena((-9, 13), sides=(2.7,)); he = runner(); she = carry(he); r2 = runner(); s2 = carry(r2); brows(he, .02, -.25); talk(he, .55, 1.1); dirt = mat('#e3c48c', .95); G = [(ball((0, 0, 0), .035, dirt, None, 8), np.random.default_rng(i).uniform((-1, .2, 1, 0), (1, 2, 3, 1))) for i in range(26)]
    def u(t):
        y = 4.2 - 6.2 * t; run(he, t + .1); he['root'].location.y = y; run(r2, t + .3); r2['root'].location = (.95, y + 3.0, r2['root'].location.z); flap(she, t); flap(s2, t); cheer(F, t); gaze(he, 0, -.005)
        for o, (a, b, c, p) in G: q = (t * 2.2 + p) % 1; o.location = (a * .5 * q, y + .2 + b * q, .05 + c * q - 2.6 * q * q)
        look((mix(-2.9, -2.1, t / T), y - mix(1.7, 1.2, t / T), .42), (.05, y + mix(.1, .25, t / T), 1.12), 24, .09)
    return u, 1

def w02(T):   # てんびん：妻と、同じ重さのビール
    sky('#ffd98a', '#f7a63b', 1.0); box((0, 5, 2), (40, .1, 24), mat('#f9b54a', .95)); box((0, 0, -.03), (40, 16, .06), mat('#e8963a', .9)); wd, nv = mat('#8a5a34', .6), mat('#16204F', .5); lathe([(0, .42, 0), (1.0, .06, 0)], nv, None, 4, axis='z').rotation_euler = (0, 0, math.pi / 4); B = empty(); B.location = (0, 0, 1.02); box((0, 0, 0), (4.1, .9, .09), wd, B, .03)
    she = human(*SHE, True, True, {x: ((x * .4, .04, .3), (x * .34, -.1, .02)) for x in (1, -1)}, '#2a2f42'); helmet(she); she['root'].parent = B; she['root'].location = (-1.35, .1, .15); C = [crate(B) for _ in range(4)]; m = mug(B, 1.1); light('AREA', (-1.5, -4, 4), 330, '#fff3dc', 2, None, (0, 0, 1.4)); light('SUN', (0, 0, 0), 1.6, '#ffe6c0', .1, None, (.5, .7, -1)); D0 = [.05 + .13 * i for i in range(5)]
    def u(t):
        n = sum(1 for d in D0 if t > d + .16); tgt = [.27, .2, .12, .05, .0, .0][n]; w = 0
        for d in D0: v = t - d - .16; w += 0 if v < 0 else .05 * math.exp(-v * 7) * math.sin(v * 26)
        B.rotation_euler = (0, -tgt - w, 0)
        for i, c in enumerate(C + [m]): k = min(1, max(0, (t - D0[i]) / .16)); c.location = (1.25 + (.05 if i % 2 else -.04) * (i < 4), 0, .05 + i * .345 + (1 - k * k) * 3.2); [setattr(o, 'hide_render', t < D0[i]) for o in c.children_recursive]
        she['root'].location.z = .15 + max(0, w) * 1.2; talk(she, .3 + .4 * abs(math.sin(t * 9)), .9); brows(she, .04, .1); she['head'].rotation_euler = (.05, 0, .5 * ease(t / .4)); gaze(she, .012, 0)
        p, l = zoom(t, T, (.0, -7.2, 1.7), (.05, -5.6, 2.0), 30, 32); look(p, (0, 0, 1.75), l, .03)
    return u, 2

def w03(T):   # 大会の全景：何組も走る
    F = arena((-14, 20), .9); R = []
    for i, (x, y) in enumerate(((-.9, 0), (.8, 2.6), (-.2, 5.4), (1.0, 8.2))): he = runner(); she = carry(he); R.append((he, she, x, y))
    ar = mat('#1c4fa8', .6); [box((x * 2.1, -4.6, 1.7), (.25, .25, 3.4), ar) for x in (1, -1)]; box((0, -4.6, 3.6), (4.7, .3, .8), ar, None, .03); n = txt('WIFE CARRYING', .37, mat('#ffffff', .6, 0, .4), None, .02); n.rotation_euler = (math.pi / 2, 0, 0); n.location = (0, -4.78, 3.58)
    def u(t):
        for i, (he, she, x, y) in enumerate(R): run(he, t + i * .13, 2.5); he['root'].location.x = x; he['root'].location.y = y - 3.3 * t; flap(she, t + i)
        cheer(F, t); k = ease(t / T); look((mix(-1.9, 1.3, k), mix(-9.5, -8.6, k), mix(.7, 2.7, k)), (0, 0, mix(2.2, 1.7, k)), 25, mix(-.06, .03, k))
    return u, 2

def w04(T):   # いいところ：ふたりで親指を立てる
    F = arena((-4, 12)); he = human(SKIN, '#1d1512', '#2f6fd0', False, False, {1: ((.42, -.05, .34), (.38, -.3, .56)), -1: ((-.36, .02, .28), (-.3, -.02, .02))}); she = human(*SHE, True, False, {-1: ((-.42, -.05, .34), (-.38, -.3, .56)), 1: ((.36, .02, .28), (.3, -.02, .02))}, '#2a2f42'); helmet(she); smile(he, .09, .05); smile(she, .08, .05); s, s2 = mat(SKIN, .55), mat(SKIN2, .55); limb((.38, -.33, .58), (.38, -.33, .72), .026, s, he['up']); limb((-.38, -.33, .58), (-.38, -.33, .72), .024, s2, she['up'])
    def u(t):
        g = back(t / .25); he['root'].location = (mix(-1.6, -.42, g), 0, .84 + .05 * abs(math.sin(t * 9))); she['root'].location = (mix(1.6, .42, g), .05, .84 + .05 * abs(math.sin(t * 9 + 1.4))); he['head'].rotation_euler = (0, .1, .1); she['head'].rotation_euler = (0, -.1, -.1); brows(he, .04, .1); brows(she, .04, .1); cheer(F, t); blink(she, .9 if .5 < t < .62 else 0)
        p, l = zoom(t, T, (.3, -3.6, 1.0), (0, -2.9, 1.35), 28, 31); look(p, (0, 0, 1.5), l, -.05)
    return u, 2

def w05(T):   # 指輪の箱をあけたら、からっぽ（結婚していなくても出られる）
    sky('#c6ecd6', '#58c08f', 1.0); box((0, 4, 2), (30, .1, 20), mat('#69c79a', .95)); box((0, 0, -.05), (30, 12, .1), mat('#4fae82', .9)); nv, vl = mat('#7a1730', .6), mat('#f7ecd9', .9); B = empty(); B.location = (0, 0, .03); box((0, 0, .3), (1.5, 1.2, .6), nv, B, .08); box((0, -.02, .6), (1.3, 1.0, .04), vl, B, .02); [box((0, y, .625), (1.2, .17, .05), vl, B, .02) for y in (-.12, .12)]; box((0, 0, .632), (1.0, .05, .02), mat('#c9b48e', .9), B)
    L = empty(B); L.location = (0, .6, .62); box((0, -.6, .2), (1.5, 1.2, .4), nv, L, .08); box((0, -.6, .02), (1.3, 1.0, .03), vl, L, .02); M = empty(); wn = mat('#cbb58d', .9); W_ = [mesh([(0, 0, 0), (x * .3, .16, 0), (x * .34, -.02, 0), (x * .12, -.05, 0), (x * .2, -.2, 0), (x * .06, -.16, 0)], [(0, 1, 2, 3), (0, 3, 4, 5)], wn, M) for x in (1, -1)]; ball((0, 0, 0), (.035, .12, .035), mat('#7d6847', .9), M, 12); light('AREA', (-2, -4, 4), 260, '#fff6e6', 2, None, (0, 0, .6)); light('SUN', (0, 0, 0), 1.7, '#fff0d8', .1, None, (.5, .6, -1))
    def u(t):
        k = back((t - .12) / .22) if t > .12 else 0; L.rotation_euler = (-1.85 * k, 0, 0); q = max(0, t - .3); M.scale = (.9,) * 3 if q else (.001,) * 3; M.location = (.3 * math.sin(q * 5), -.1 - .4 * q, .75 + 1.05 * q + .12 * math.sin(q * 14)); M.rotation_euler = (.9, .2 * math.sin(q * 6), .5 * math.sin(q * 4))
        for x, w in zip((1, -1), W_): w.rotation_euler = (0, -x * 1.0 * math.sin(q * 34), 0)
        z = ease(t / T); look((mix(.9, .25, z), mix(-3.7, -3.1, z), mix(2.1, 1.75, z)), (0, 0, .95), 33, mix(.08, -.03, z))
    return u, 2

def w06(T):   # 250メートル：カメラがコースの上を、先まで飛んでいく
    F = arena((-46, 10), 1.5); he = runner(); she = carry(he); lg = mat('#a8743f', .8); talk(he, .5, 1.1); brows(he, .03, .35)
    for y in (-12, -30): [lathe([(-1.7, .24, 0), (1.7, .24, 0)], lg, None, 18, axis='x').__setattr__('location', (0, y + d, z)) for d, z in ((-.26, .22), (.26, .22), (0, .64))]
    wt = mat('#2f8fd0', .05); box((0, -21, .02), (3.4, 4.5, .06), wt)
    for i in range(1, 6): o = txt(str(i * 50), 1.0, mat('#ffffff', .8, 0, .5), None, .01); o.location = (0, -i * 8.4 + 2.2, .03); o.rotation_euler = (0, 0, math.pi)
    def u(t):
        k = ease((t - .35) / (T - .45)); run(he, t); he['root'].location.y = 1 - 3 * t; flap(she, t); cheer(F, t); look((mix(.9, 0, min(1, k * 3)), mix(4.6, -31, k), mix(2.2, 5.2, math.sin(math.pi * k)) + .3 * k), (0, mix(-6, -46, k), mix(.6, -.5, k)), 22, .1 * math.sin(k * math.pi))
    return u, 1

def w07(T):   # かついで走る：横から並んで。汗だく
    F = arena((-16, 12), .8); he = runner(); she = carry(he); talk(he, .75, 1.0); brows(he, .03, .4); blink(he, .35)
    for d in he['drop']: d.hide_render = False
    dm = mat('#a9d8ff', .05); r = np.random.default_rng(2); S = [(ball((0, 0, 0), (.016, .02, .022), dm, None, 10), *r.uniform((-.5, .6, .1, 0), (.5, 2.2, 1.0, 1))) for _ in range(16)]
    def u(t):
        run(he, t, 2.7); y = 1.5 - 4.5 * t; he['root'].location.y = y; flap(she, t, 1.4); cheer(F, t); talk(she, .4 + .4 * abs(math.sin(t * 12)), 1); brows(she, .04, .3)
        for i, d in enumerate(he['drop']): d.location.z = d['z'] - .16 * ((t * 2 + i * .33) % 1)
        for o, a, b, c, p in S: q = (t * 1.8 + p) % 1; o.location = (a * q, y - .3 + b * q, 1.95 + c * q - 1.7 * q * q)
        she['head'].rotation_euler.z += 1.0; k = ease(t / T); look((mix(-1.5, -1.25, k), y + mix(.0, .35, k), mix(.3, .36, k)), (0, y + .62, mix(.72, .66, k)), 25, -.1)
    return u, 1

def pool(level=1.0):
    sky('#bfe3f5', '#4f9be0', 1.0); box((0, 9, 2), (40, .1, 9), mat('#4c8f5c', .95)); F = crowd((-2.6, -1.8, -1.0, -.2, .6, 1.4, 2.2, 3.0), (7.0, 7.9), 4)
    for o, z, p in F: o.rotation_euler = (0, 0, 0)
    return [(o, z + .9, p) for o, z, p in F]
def w08(T):   # 水：とびこんだしぶき
    F = pool(); wt = mat('#1f8fd6', .06); r = np.random.default_rng(3); n = 90; X, Y = np.meshgrid(np.linspace(-6, 6, n), np.linspace(-4, 6.2, n), indexing='ij'); V = np.stack([X, Y, 0 * X], -1).reshape(-1, 3); I = np.arange(n * n).reshape(n, n); S = mesh(V, np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4).tolist(), wt); box((0, 6.6, .3), (14, .8, .9), mat('#e3c48c', .95)); he = runner(); she = carry(he); talk(he, .9, 1.1); brows(he, .05, .4); wm = mat('#dff3ff', .1, 0, .15); hit = min(.62, T * .33); a = r.uniform(0, 2 * math.pi, 130); sp = r.uniform(.5, 2.5, 130); up_ = r.uniform(2.0, 6.0, 130); D = [ball((0, 0, 0), s, wm, None, 10) for s in r.uniform(.025, .1, 130)]; light('SUN', (0, 0, 0), 3.4, '#fff0d4', .03, None, (.4, .7, -1)); light('AREA', (0, -5, 3), 200, '#eef4ff', 3, None, (0, 0, 1))
    def u(t):
        v = t - hit; y = 1.4 - 1.9 * t; run(he, t, 2.2, .7); q = max(0, v); he['root'].location = (0, y, (.84 + 1.0 + 1.1 * t - 1.9 * t * t) if v < 0 else max(-.12, .95 - 4.2 * q) + .06 * math.sin(q * 9)); flap(she, t, 1.6); cheer(F, t); R_ = np.hypot(X, Y - 1.4 + 1.9 * hit + 1.2 * q); Z = .035 * np.sin(X * 3 + t * 5) + .03 * np.sin(Y * 4 - t * 6) + (.42 * np.exp(-q * 2.2) * np.sin(R_ * 5 - q * 13) * np.exp(-((R_ - 2.6 * q) / .8) ** 2) if v > 0 else 0); V[:, 2] = Z.reshape(-1); S.data.vertices.foreach_set('co', V.ravel()); S.data.update()
        for i, o in enumerate(D): o.hide_render = v < 0; z = .05 + up_[i] * q - 5.2 * q * q; o.location = (math.cos(a[i]) * (.25 + sp[i] * q), 1.4 - 1.9 * hit + math.sin(a[i]) * (.25 + sp[i] * q), z)
        k = ease(t / T); look((mix(-.9, -.5, k), mix(-4.4, -3.7, k), mix(.55, .75, k)), (0, 0, mix(1.35, 1.05, k)), 26, .06)
    return u, 1

def w09(T):   # 人気のかつぎ方：台の上でぐるっと見せる
    sky('#cfe0ff', '#6d8fe0', 1.0); box((0, 7, 2), (50, .1, 30), mat('#7f9eea', .95)); box((0, 0, -.05), (50, 20, .1), mat('#6a88d8', .9)); lathe([(0, 1.3, 0), (.14, 1.3, 0), (.18, 1.24, 0)], mat('#ffffff', .4), None, 48, axis='z'); P = empty(); P.location = (0, 0, .18); he = runner(); she = carry(he); he['root'].parent = P; smile(he, .08, .04); light('AREA', (-2, -4, 4), 300, '#fff6e6', 2, None, (0, 0, 1.2)); light('SUN', (0, 0, 0), 1.6, '#fff0d8', .1, None, (.4, .7, -1))
    def u(t): P.rotation_euler = (0, 0, mix(-.3, -1.75, ease(t / T))); he['up'].rotation_euler = (.12, 0, 0); brows(he, .03, .05); flap(she, t, .3); k = ease(t / T); look((0, mix(-4.6, -4.0, k), mix(1.6, 1.35, k)), (0, 0, 1.3), 31, .03)
    return u, 2

def w19(T):   # 妻は、さかさま：水の中でさかさまの顔
    sky('#0f7fc4', '#8fe0ff', .9); fog = ('#1487c8', 1.8, 11); box((0, 0, -.05), (30, 30, .1), mat('#d9c48e', .95, fog=fog)); he = runner(); she = carry(he, -.5); [ball((x * .128, -.135, -.135), (.092, .092, .078), mat(SKIN2, .5), she['head'], 24) for x in (1, -1)]; talk(she, .02, .5); br = mat('#e9fbff', .03, 0, .3); r = np.random.default_rng(5); B = [(ball((0, 0, 0), s, br, None, 10), *r.uniform((-1.1, -.6, 0), (1.1, 1.6, 1))) for s in r.uniform(.012, .05, 60)]; M = [(ball((0, 0, 0), s, br, None, 12), i / 9) for i, s in enumerate(r.uniform(.02, .055, 9))]; light('AREA', (0, .5, 4), 420, '#dff6ff', 2, None, (0, .3, 0)); light('AREA', (-1.2, 2.4, .6), 46, '#e8fbff', 1.2, None, (0, .7, .6)); sf = mat('#d8f6ff', .1, 0, .7); X_ = terrain((14, 14), 60, lambda x, y: .08 * np.sin(x * 3) + .08 * np.sin(y * 4 + x), sf, (0, 0, 1.85))
    def u(t):
        run(he, t, 1.1, .55, .1); he['root'].location.z = .84; he['root'].rotation_euler = (0, 0, 0); gaze(she, .012 * math.sin(t * 9), 0); brows(she, .045, .3); she['head'].rotation_euler = (.2, .12 * math.sin(t * 4), 1.05 + .1 * math.sin(t * 3)); X_.location = (.15 * t, .1 * math.sin(t * 2), 0)
        for o, x, y, p in B: q = (t * .6 + p) % 1; o.location = (x + .05 * math.sin(t * 7 + p * 9), y + .4, .05 + 1.8 * q)
        c = she['head'].matrix_world @ Vector((0, -.3, -.17))
        for o, p in M: q = (t * 1.2 + p) % 1; o.location = (c.x + .1 * math.sin(q * 9 + p * 7), c.y + .16 + .1 * q, c.z + 1.2 * q)
        k = ease(t / T); look((mix(-2.7, -1.75, k), mix(-.5, .2, k), mix(.62, .42, k)), (.0, .62, mix(.85, .6, k)), 27, mix(-.08, .06, k))
    return u, 1

def w10(T):   # 落とす：砂にささった足
    F = arena((-6, 12)); he = runner(); she = human(*SHE, True, {1: ((.2, -.18, -.36), (.34, -.1, -.74)), -1: ((-.2, .1, -.38), (-.3, .1, -.76))}, 'down', '#2a2f42'); R = she['root']; talk(he, .8, 1.0); brows(he, .06, .4); sand = mat('#e3c48c', .95); [ball((x, y, -.06), (a, a, .2), sand, None, 20) for x, y, a in ((0, -1.3, .55), (.35, -1.2, .3), (-.38, -1.4, .28))]; G = [(ball((0, 0, 0), .05, sand, None, 8), *np.random.default_rng(i).uniform((-2, -2, 2), (2, 2, 4.4))) for i in range(40)]; hit = .3
    def u(t):
        v = t - hit; run(he, min(t, .34), 2.4, 1 if v < 0 else .25); he['root'].location.y = .6 - .9 * min(t, .4); he['head'].rotation_euler = (.35 * ease(v / .15), 0, 0); gaze(he, 0, -.02 * ease(v / .1)); k = min(1, t / hit); R.location = (0, mix(.4, -1.3, k), mix(2.3, .26, k * k)); R.rotation_euler = (math.pi * (1 if v >= 0 else mix(.4, 1, k)) + (.1 * math.sin(v * 24) * math.exp(-v * 3) if v > 0 else 0), 0, .25 * math.sin(max(0, v) * 14) * (v > .3)); cheer(F, t)
        for o, a, b, c in G: q = max(0, v); o.hide_render = v < 0; o.location = (a * q, -1.3 + b * q, c * q - 5 * q * q)
        z = ease(t / T); look((mix(.9, .55, z), mix(-5.0, -4.3, z), mix(.75, .95, z)), (0, -.6, 1.12), 27, .06)
    return u, 1

def w11(T):   # すぐ、かつぎ直す：真顔のまま持ち上がる妻のアップ
    F = arena((-12, 9)); he = runner(); she = carry(he, -.32); talk(she, 0, .7); brows(she, -.01, -.2); sand = mat('#e3c48c', .95); [ball(p, s, sand, she['head'], 12) for p, s in (((.12, -.25, .06), .035), ((-.16, -.22, -.08), .045), ((.05, -.27, -.1), .025), ((-.03, -.24, .16), .03))]
    def u(t):
        g = back((t - .1) / .3) if t > .1 else 0; run(he, max(0, t - .55), 2.6, ease((t - .5) / .3), .16); he['up'].rotation_euler.x = mix(.95, .16, g); y = -4 * max(0, t - .6); he['root'].location.y = y; he['root'].location.z -= .28 * (1 - g); flap(she, t, .5 if t > .6 else 0); gaze(she, 0, 0); she['head'].rotation_euler.z += 1.05; blink(she, .45 if not .9 < t < 1.0 else 1); cheer(F, t)
        k = ease((t - .2) / (T - .2)); look((mix(-1.5, -2.5, k), y + mix(.3, -.4, k), mix(.4, .7, k)), (0, y + mix(.75, .3, k), mix(.5, 1.05, k)), 27, mix(.12, -.05, k))
    return u, 1

def w12(T):   # それでも、速い人なら：足もとを駆けぬける
    F = arena((-14, 12), .8); R = []
    for i, x in enumerate((-.75, .85)): he = runner(); she = carry(he); brows(he, .0, -.3); smile(he, .07, .01); R.append((he, she, x))
    def u(t):
        for i, (he, she, x) in enumerate(R): run(he, t + i * .17, 3.1); he['root'].location.x = x; he['root'].location.y = 4.6 + i * 1.5 - 5.6 * t / T; flap(she, t + i, 1.4)
        cheer(F, t); look((.05, -1.6, .16), (-.1, mix(4.6, .2, t / T), mix(.95, 1.25, t / T)), 17, .1)
    return u, 1

def w20(T):   # 1分ほど：ゴールのテープ
    F = arena((-12, 10), .8); he = runner(); she = carry(he); talk(he, .7, 1.2); blink(he, .7); brows(he, .05, .2); rd = mat('#ff3d4f', .5, 0, .3); n = 40; ys = np.linspace(-1.75, 1.75, n); TP = mesh([(x, 0, z) for x in ys for z in (1.12, 1.22)], [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(n - 1)], rd); [lathe([(0, .06, 0), (1.9, .06, 0)], mat('#ffffff', .5), None, 12, axis='z').__setattr__('location', (x * 1.8, 0, 0)) for x in (1, -1)]; r = np.random.default_rng(4); cs = ['#ff4d6a', '#ffd23c', '#3f8cff', '#ffffff', '#45c98a']; C = [(box((0, 0, 0), (.09, .05, .008), mat(cs[i % 5], .7)), *r.uniform((-2.2, -2.6, 1, -6, 0), (2.2, 2.6, 3.8, 6, 1))) for i in range(110)]; hit = .32
    def u(t):
        y = .3 - 3.6 * min(t, .9) - 1.2 * max(0, t - .9) + 3.6 * hit; run(he, t, 2.7, 1 if t < .9 else .6); he['root'].location.y = y; flap(she, t, 1.4); cheer(F, t); f = min(0, y - .42); V = []
        for x in ys: w = max(0, 1 - abs(x) / .5) ** .5 if f < 0 else 0; d = f * (math.exp(-(max(0, abs(x) - .25)) * 1.6)); V += [(x * (1 - .1 * min(1, -f)), d, z + .06 * math.sin(x * 5 + t * 18) * min(1, -f)) for z in (1.12, 1.22)]
        TP.data.vertices.foreach_set('co', np.array(V).ravel()); TP.data.update()
        for o, x, yy, z, a, p in C: q = max(0, t - hit); o.hide_render = q <= 0; o.location = (x + .15 * math.sin(q * 6 + p * 9), yy - 1.2, .3 + z * min(1, q * 5) - .55 * q); o.rotation_euler = (a * q, a * q * 1.3, p * 6)
        k = ease(t / T); look((mix(-1.1, -.5, k), y - mix(3.4, 2.7, k) if t < .9 else min(-3.6, y - 2.5), mix(.7, 1.0, k)), (0, y + .1, 1.38), 27, -.07)
    return u, 1

def bar():
    """夜の部屋。ひとりで乾杯"""
    sky('#0a0d1c', '#05060d', .6); box((0, 2.9, 1.5), (9, .1, 5), mat('#3a4a86', .9)); box((0, 0, -.02), (9, 9, .04), mat('#1a1420', .8)); wd = mat('#6b4030', .4); box((0, -.8, .86), (2.2, .8, .07), wd, None, .02); light('SPOT', (0, -.8, 3.0), 330, '#ffd09a', .15, None, (0, -.3, .8), 100); light('AREA', (-1.8, -2.2, 1.9), 40, '#a9b8ff', 1.6, None, (0, 0, 1.4)); c = crate(); c.location = (.62, -.72, .9); c.scale = (.62,) * 3; c2 = crate(); c2.location = (-.8, -.72, .9); c2.scale = (.6,) * 3
def w13(T):   # ごきげんで乾杯する彼の、うしろに彼女
    bar(); he = human(SKIN, '#1d1512', '#2f6fd0', False, False, {-1: ((-.44, -.1, .34), (-.3, -.42, .5)), 1: ((.36, -.05, .28), (.2, -.4, .1))}); he['root'].location = (-.12, 0, .84); m = mug(he['up'], .42); m.location = (-.3, -.52, .42); smile(he, .09, .05); he['drop'][0].hide_render = True; she = girl((.72, .95, .84), -.2); brows(she, 0, -.32); gaze(she, -.006, -.012); sp = light('SPOT', (1.0, -.4, 3.3), 0, '#ff5a4a', .1, None, (.72, 1.2, 1.7), 34); hs = [o for o in she['root'].children_recursive if o.hide_render]; on = .3
    def u(t):
        o = t > on; sp.data.energy = 520 if o and not .1 < t - on < .15 else 0; show(she, o, hs); talk(she, .25 + .4 * abs(math.sin(t * 13)) if o else 0, .8); blink(he, .95 if t < on + .12 else 0); gaze(he, .024 * ease((t - on - .12) / .1), 0); brows(he, .03 + .02 * ease((t - on - .1) / .1), .3 * ease((t - on - .1) / .1)); he['up'].rotation_euler = (0, .05 * math.sin(t * 8) * (t < on), 0)
        k = ease((t - on + .1) / .4); look((mix(-.1, -.3, k), mix(-2.3, -2.7, k), 1.72), (mix(.1, .32, k), 0, 1.62), 33, .05 * k)
    return u, 2

def w14(T):   # 「何の日？」：上からおおいかぶさる顔
    sky('#7a0f1e', '#2a0410', 1); box((0, 3.5, 2), (30, .1, 40), mat('#a3182c', .9, 0, .25)); she = girl((0, 0, .84), 0); light('AREA', (.8, -1.8, 1.0), 60, '#ffb9a0', 1, None, (0, 0, 1.85)); light('AREA', (0, 1.6, 2.9), 170, '#ff3040', 1.4, None, (0, 0, 1.8))
    def u(t): talk(she, .55 * abs(math.sin(t * 13)) if t < .6 else 0, .8); she['up'].rotation_euler = (.38 * ease(t / .3), 0, 0); she['head'].rotation_euler = (.12, -.16 * ease(t / .5), 0); gaze(she, 0, -.012); brows(she, 0, -.36); p, l = zoom(t, T, (.1, -2.3, .9), (.04, -1.45, 1.0), 30, 21, .35); look(p, (0, -.42, 1.72), l, -.1 * ease(t / .5))
    return u, 2

def w15(T):   # 記念日を忘れる：彼がまっ白に固まって、ジョッキが落ちる
    sky('#20242f', '#0a0c12', 1); box((0, 3, 2), (14, .1, 14), mat('#2b3040', .9)); wh = '#c9ccd4'; he = human(wh, '#6d717c', '#8b909c', False, False, {1: ((.42, -.1, .34), (.24, -.42, .5)), -1: ((-.36, .02, .28), (-.3, -.04, .02))}, '#6d717c'); he['root'].location = (0, 0, .84); m = mug(None, .42); talk(he, .75, .8); brows(he, .06, .4); light('AREA', (-1.2, -2.6, 2.6), 90, '#dfe6ff', 1, None, (0, 0, 1.5)); light('AREA', (1.4, 1.4, 2.6), 90, '#ff5a50', 1, None, (0, 0, 1.6)); dk = mat('#14161d', .9); CR = [tube([(-.05, -.292, .2), (.0, -.3, .13), (-.04, -.302, .06), (.015, -.3, .0)], .005, dk, he['head']), tube([(.16, -.25, -.02), (.12, -.262, -.08), (.15, -.23, -.14)], .005, dk, he['head'])]
    def u(t):
        q = max(0, t - .15); m.location = (.2, -.54, 1.26 - 4.9 * q * q); m.rotation_euler = (q * 3, q * 2, 0); j = .006 * math.sin(t * 90); he['head'].location.x = j; gaze(he, j, 0)
        for i, o in enumerate(CR): o.hide_render = t < .3 + i * .2
        p, l = zoom(t, T, (.35, -2.6, 1.5), (.1, -1.7, 1.72), 34, 33); look(p, (0, 0, 1.66), l, .05)
    return u, 1

def giant(he, s, z=.62):
    """彼の背中に、何倍も大きい彼女が横ずわり（腕ぐみ）"""
    she = human(SKIN2, '#3a1f1a', '#b84a66', True, {1: ((.42, -.2, .02), (.5, -.26, -.36)), -1: ((.2, -.36, .04), (.28, -.42, -.34))}, 'cross', '#2a3560'); R = she['root']; R.parent = he['up']; R.scale = (s,) * 3; R.location = (0, .2 + .1 * s, z + .1 * s); brows(she, 0, -.34); talk(she, 0, .7); gaze(she, 0, -.02); return she
def w16(T):   # もっと重いもの：巨大な彼女を背負って、地面が割れる
    street('night'); he = runner(); he['up'].rotation_euler = (1.0, 0, 0); she = giant(he, 3.0, .5); she['root'].rotation_euler = (-1.0, 0, 0); talk(he, .8, 1.1); brows(he, .05, .4); light('AREA', (-2, -4, 3.5), 260, '#ffb7a0', 2, None, (0, 0, 2.4)); light('AREA', (3, 3, 7), 500, '#ff4a40', 2, None, (0, 0, 4)); dk = mat('#0c0d12', .9); r = np.random.default_rng(2); CK = []
    for i in range(9): a = i * .7 + r.uniform(-.2, .2); p = [(0, -.1, .012)]; [p.append((p[-1][0] + math.cos(a + w) * .32, p[-1][1] + math.sin(a + w) * .32, .012)) for w in r.uniform(-.7, .7, 5)]; CK.append(tube(p, .022, dk))
    for d in he['drop']: d.hide_render = False
    def u(t):
        k = back(t / .22); v = t - .1; q = .03 * math.sin(max(0, v) * 40) * math.exp(-max(0, v) * 4); he['root'].location = (0, 0, .84 - .2 * k + q); [setattr(J, 'rotation_euler', (-.95 * k, 0, 0)) for J in he['hip']]; [setattr(K, 'rotation_euler', (1.25 * k, 0, 0)) for K in he['knee']]; she['root'].location.z = .84 + 3.0 * (1 - min(1, t / .1)) ; he['head'].rotation_euler = (-.75, .05 * math.sin(t * 40), 0); she['head'].rotation_euler = (.3, 0, .06 * math.sin(t * 3))
        for o in CK: o.scale = (max(.001, ease(v / .15)),) * 2 + (1,)
        p, l = zoom(t, T, (-1.7, -5.0, .5), (-1.2, -4.4, .65), 19, 18); look(p, (.15, 0, 2.2), l, .05)
    return u, 1

def w17(T):   # もっと長く：小さな星を、昼も夜も歩きつづける
    sky('#0c1030', '#050716', 1, 5); g = empty(); R0 = 3.2; ball((0, 0, 0), R0, mat('#7fb56a', .95), g, 64); r = np.random.default_rng(6); rk, tr, lf = mat('#8c8478', .95), mat('#5a4030', .9), mat('#3f8a55', .9)
    for i in range(60):
        v = Vector(r.normal(size=3)).normalized()
        if abs(v.x) < .28: continue
        P = empty(g); P.location = v * R0; P.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
        if i % 3: lathe([(0, .05, 0), (.3, .04, 0)], tr, P, 8, axis='z'); lathe([(.2, .26, 0), (.85, .01, 0)], lf, P, 10, axis='z')
        else: ball((0, 0, .05), r.uniform(.08, .2), rk, P, 10)
    ring_ = [ball((.1 * (1 if i % 2 else -1), R0 * 1.001 * math.cos(a), R0 * 1.001 * math.sin(a)), (.05, .02, .09), mat('#c9ab74', .95), g, 8) for i, a in enumerate(np.arange(0, 2 * math.pi, .09))]
    for i, o in enumerate(ring_): o.rotation_euler = (np.arange(0, 2 * math.pi, .09)[i], 0, 0)
    he = runner(); he['up'].rotation_euler = (.9, 0, 0); she = giant(he, 2.1, .5); she['root'].rotation_euler = (-.9, 0, 0); talk(he, .7, 1); brows(he, .04, .4); O = empty(); sn = ball((0, 0, 7.4), .8, mat('#ffcf4a', .5, 0, 4), O, 28); mn = ball((0, 0, -7.4), .6, mat('#dfe6ff', .5, 0, 1.6), O, 28); L = light('SUN', (0, 0, 0), 3, '#fff0d0', .05); light('AREA', (-4, -7, 7), 900, '#cfd8ff', 3, None, (0, 0, 4))
    def u(t):
        g.rotation_euler = (.5 * t, 0, 0); run(he, t, 1.7, .7, .9); he['root'].location = (0, 0, R0 + he['root'].location.z); he['head'].rotation_euler = (-.7, 0, 0); she['head'].rotation_euler = (.15, 0, .05 * math.sin(t * 4)); w = t * 5.2; O.rotation_euler = (0, w - .5, 0); O.location = (0, 3.0, 2.6); d = Vector((math.sin(w - .5), .6, math.cos(w - .5))); L.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); L.data.energy = 1.4 + 3.2 * max(0, d.z)
        k = ease(t / T); look((mix(-2.6, -3.4, k), mix(-6.4, -11.8, k), mix(4.6, 5.0, k)), (0, 0, mix(5.35, 4.0, k)), 32, .06)
    return u, 2

def w18(T):   # 覚えていた朝：こんどは笑顔の彼女をおんぶ。花束つき
    sky('#ffd9e0', '#f7a9bd', 1.05); box((0, 9, 2), (50, .1, 30), mat('#f9c3cf', .95)); box((0, 0, -.03), (50, 24, .06), mat('#f3b3c1', .95)); he = runner(); smile(he, .09, .05); she = human(*SHE, True, {x: ((x * .33, -.42, -.02), (x * .3, -.62, -.36)) for x in (1, -1)}, {1: ((.3, -.35, .6), (.12, -.62, .5)), -1: ((-.5, -.05, .75), (-.52, -.12, 1.08))}, '#2a3560'); R = she['root']; R.parent = he['up']; R.location = (.12, .34, .6); smile(she, .085, .05); B = empty(R); B.location = (-.52, -.13, 1.1); lathe([(-.18, .03, 0), (.12, .15, 0)], mat('#fff6ea', .8), B, 24, axis='z'); cs = ['#ff5470', '#ff9a3c', '#ffffff', '#ffd23c', '#8d6bff']
    for i in range(20): a = i * 2.4; d = .15 * math.sqrt(i / 20); ball((d * math.cos(a), d * math.sin(a), .17 + .06 * (1 - i / 20)), .05, mat(cs[i % 5], .7), B, 14)
    r = np.random.default_rng(6); rd = mat('#ff3d64', .4, 0, .4); H = [(heart(r.uniform(.05, .12), rd), *r.uniform((-1.2, .3, 0, 0), (1.2, 1.2, 1, 6))) for _ in range(16)]; light('AREA', (-1.5, -4, 3), 230, '#fff3e6', 2, None, (0, 0, 1.4)); light('SUN', (0, 0, 0), 1.6, '#ffe9d0', .1, None, (.5, .7, -1))
    def u(t):
        run(he, t, 2.0, .6, .14); brows(he, .03, .1); brows(she, .035, .12); she['head'].rotation_euler = (.0, .18, .08 * math.sin(t * 8)); blink(she, .9 if .3 < t < .9 else 0)
        for o, x, y, z, p in H: a = (z + t * .6) % 1; o.location = (x + .06 * math.sin(t * 3 + p), y, .4 + 2.6 * a); o.rotation_euler = (0, .2 * math.sin(t * 4 + p), t * 2 + p)
        k = ease(t / T); look((mix(-1.3, -.7, k), mix(-4.2, -3.7, k), mix(1.2, 1.5, k)), (0, 0, 1.55), 32, .04)
    return u, 2

if __name__ == '__main__': road.main(globals())
