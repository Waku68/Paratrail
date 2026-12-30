# 「何日目？」の動画（A）の3D：聞かれる・頭の中の書庫・からの引き出し・叫ぶ
from lib import *
import face

SKIN, SKIN2 = '#d99a76', '#e8b394'
def person(skin, hair, shirt, long=False):
    """正面は -y。動かせる所は辞書で返す"""
    P = empty(); H_ = empty(P); H_.location = (0, 0, 1.52); s = mat(skin, .55); h = mat(hair, .6); t = mat(shirt, .8); w = mat('#f4f1ec', .15); k = mat('#120d10', .1); lip = mat('#7c2f33', .5); br = mat(hair, .8)
    lathe([(.0, (.36, .22), 0), (.55, (.4, .24), 0), (.95, (.46, .25), 0), (1.12, (.42, .22), 0), (1.2, (.2, .16), 0), (1.25, (.14, .13), 0)], t, P, 36, axis='z')
    lathe([(1.1, .115, 0), (1.42, .11, 0)], s, P, 24, axis='z')
    ball((0, 0, 0), (.27, .28, .34), s, H_, 40); ball((0, .015, -.16), (.215, .23, .2), s, H_, 32)
    for x in (1, -1): ball((x * .27, .02, -.02), (.045, .06, .085), s, H_, 20)
    nose = ball((0, -.28, -.04), (.026, .036, .034) if long else (.04, .05, .055), s, H_, 20)
    # 髪：頭より少し大きい丸を、うしろと上だけ見えるようにずらす
    ball((0, .055, .075), (.3, .295, .315), h, H_, 36)
    if long:
        ball((0, .12, -.2), (.33, .22, .46), h, H_, 36); ck = mat('#e0605f', .7)
        for x in (1, -1):
            q = ball((x * .262, -.045, -.17), (.075, .13, .33), h, H_, 28); q.rotation_euler = (.12, x * .1, 0); ball((x * .165, -.186, -.085), (.05, .02, .034), mat('#e3a08a', .8), H_, 20)
            for k_ in range(3): a = math.radians(38 + k_ * 24); tube([(x * .098 + x * .058 * math.cos(a), -.262, .025 + .058 * math.sin(a)), (x * .098 + x * .086 * math.cos(a - .1), -.29, .025 + .088 * math.sin(a))], .0055, k, H_)
        [ball((x * .17, -.17, .235), (.17, .1, .1), h, H_, 24).__setattr__('rotation_euler', (.35, x * .55, 0)) for x in (1, -1)]
    else: [ball((x, -.19 + abs(x) * .2, .245 + dz), (.13, .11, .085), h, H_, 24).__setattr__('rotation_euler', (.4, r, 0)) for x, dz, r in ((-.15, .0, -.5), (0, .04, .15), (.15, .01, .6))]
    D = {'root': P, 'head': H_, 'eye': [], 'pup': [], 'brow': [], 'lid': []}
    for x in (1, -1):
        D['eye'].append(ball((x * .098, -.232, .025), (.062, .045, .062), w, H_, 28)); q = ball((x * .098, -.272, .025), (.024, .012, .024), k, H_, 20); D['pup'].append(q)
        D['brow'].append(tube([(x * .045, -.285, .118), (x * .1, -.288, .137), (x * .155, -.262, .12)], .013, br, H_)); D['lid'].append(ball((x * .098, -.23, .034), (.066, .048, .062), s, H_, 24)); D['lid'][-1].rotation_euler = (-1.0, 0, 0); D['lid'][-1].hide_render = True
    D['mouth'] = ball((0, -.262, -.165), (.06, .03, .008), mat('#2a0c10', .7), H_, 28); D['lip'] = ball((0, -.258, -.165), (.072, .028, .017), lip if long else s, H_, 28); D['tongue'] = ball((0, -.27, -.2), (.03, .02, .012), mat('#d0575f', .5), H_, 20); D['tongue'].hide_render = True
    D['drop'] = []
    dm = mat('#a9d8ff', .05)
    for x, z in ((.19, .12), (-.21, .05), (.23, -.08)): q = ball((x, -.2, z), (.014, .012, .022), dm, H_, 16); q['z'] = z; q.hide_render = True; D['drop'].append(q)
    return D

def gaze(D, x, z):
    if 'style' in D: return face.gaze(D, x, z)
    for s, q in zip((1, -1), D['pup']): q.location = (s * .098 + x, -.274 + abs(x) * .25 + abs(z) * .2, .025 + z)
def brows(D, up, tilt=0):
    if 'style' in D: D['ang'] = -tilt * 1.2; face.brows(D, up * .55 if up > 0 else up, tilt); return face.blink(D, D.get('shut', 0), D['ang'])
    for s, b in zip((1, -1), D['brow']): b.location = (0, -.004, up); b.rotation_euler = (0, s * tilt, 0)
def talk(D, o, wide=1):
    if 'style' in D: return face.mouth(D, 'open' if o > .07 else 'flat', min(1, o), .55 + .45 * wide)
    D['mouth'].scale = (.05 * wide, .03, .006 + .05 * o); D['lip'].scale = (.064 * wide, .028, .015 + .054 * o)

def room():
    """夜のふたりの部屋：テーブルと、上からの明かり1つ"""
    sky('#0a0d1c', '#05060d', .6); wall = mat('#3a4a86', .9); box((0, 2.6, 1.5), (9, .1, 5), wall); box((0, 0, -.02), (9, 9, .04), mat('#1a1420', .8)); wd = mat('#5b3626', .4)
    box((0, -.75, .78), (1.7, 1.0, .06), wd, None, .02); mg = mat('#e9e4da', .3)
    for x, y in ((-.42, -.62), (.45, -.95)): m = lathe([(0, .055, 0), (.1, .06, 0)], mg, None, 24, axis='z'); m.location = (x, y, .81); c = lathe([(.09, .05, 0), (.101, .05, 0)], mat('#2a160d', .2), None, 24, axis='z'); c.location = (x, y, .812)
    # 窓の外の街の明かり
    fr = mat('#0b0f20', .6); box((1.0, 2.5, 1.75), (1.35, .06, 1.6), mat('#101a3a', .3, 0, .35)); box((1.0, 2.46, 1.75), (.05, .05, 1.6), fr); box((1.0, 2.46, 1.75), (1.35, .05, .05), fr); r = np.random.default_rng(2)
    for i in range(34): box((1 + r.uniform(-.62, .62), 2.46, 1.0 + r.uniform(0, .75) ** 1.6), (.03, .02, .03), mat(['#ffd28a', '#ff9c5c', '#9fc4ff'][i % 3], .5, 0, 5))
    sh = mat('#d9a35a', .5, 0, 1.6); p = lathe([(0, .26, 0), (.2, .1, 0), (.23, .03, 0)], sh, None, 32, axis='z'); p.location = (0, -.6, 2.36); tube([(0, -.6, 2.55), (0, -.6, 4)], .01, fr)
    light('SPOT', (0, -.72, 2.34), 260, '#ffd09a', .12, None, (0, -.7, 0), 160); light('AREA', (2.0, 1.9, 2.0), 90, '#6f92ff', 1.4, None, (0, 0, 1.4)); light('AREA', (-2.0, -2.0, 1.9), 46, '#a9b8ff', 1.6, None, (0, 0, 1.4)); return p

def a1(out, only):   # 正面：彼。まだ平気な顔。カメラがゆっくり近づく
    reset(); room(); he = person(SKIN, '#1d1512', '#2d4a7c'); fg = person(SKIN2, '#3a1f1a', '#b84a66', True); fg['root'].location = (.4, -1.55, 0); fg['root'].rotation_euler = (0, 0, math.pi - .1)
    def u(t):
        k = ease(t / 2.4); he['head'].rotation_euler = (.03 * math.sin(t * 2), .03 * math.sin(t * 1.3), .1); gaze(he, .012, -.004); brows(he, .012 * ease((t - 1.6) / .3)); talk(he, 0, .9)
        look((mix(-.55, -.3, k), mix(-3.1, -2.45, k), mix(1.72, 1.62, k)), (.03, -.2, mix(1.36, 1.47, k)), 40)
    shoot('a1', 60, u, out, only, 2)

def a2(out, only):   # 彼女が聞く
    reset(); room(); she = person(SKIN2, '#3a1f1a', '#b84a66', True); she['root'].location = (0, .1, 0); light('AREA', (1.2, -1.6, 1.8), 14, '#ffd6b0', 1, None, (0, 0, 1.5)); M = [.0, .5, .75, .3, .1, 0, 0, 0]
    env = [(0.26, .55, .8), (.95, 1.95, .7)]
    def u(t):
        o = max([math.sin(math.pi * (t - a) / (b - a)) ** .3 * h * (.45 + .55 * abs(math.sin(t * 13 + a))) if a < t < b else 0 for a, b, h in env]); talk(she, o, 1 - .2 * o); she['head'].rotation_euler = (.05 * math.sin(t * 1.4), .12 * ease((t - .8) / .7), -.06); gaze(she, 0, 0); brows(she, .02 + .014 * ease((t - 1.6) / .3), -.05)
        for l in she['lid']: l.hide_render = not (.62 < t < .74)
        for l in she['lid']: l.rotation_euler = (.35, 0, 0); l.scale = (.067, .05, .066)
        k = ease(t / 2.4); look((mix(.34, .2, k), mix(-2.0, -1.72, k), 1.54), (0, 0, 1.47), 44)
    shoot('a2', 72, u, out, only, 2)

def cabinets():
    sky('#04060e', '#020308', .4); m = mat('#53678a', .5, .2); fm = mat('#6480b0', .45, .2); hm = mat('#c9b27a', .3, .9); lb = mat('#e6dfcb', .7); box((0, 6, -.02), (12, 40, .04), mat('#10141f', .25))
    for sx in (-1, 1):
        for j in range(15):
            y = j * 1.0 - 1.5; box((sx * 1.55, y, 1.55), (.9, .96, 3.1), m)
            for z in range(4):
                if sx == 1 and j == 5 and z == 1: continue
                box((sx * 1.085, y, .42 + z * .76), (.05, .9, .7), fm, None, .015); box((sx * 1.05, y, .5 + z * .76), (.012, .3, .14), lb); tube([(sx * 1.04, y - .1, .3 + z * .76), (sx * 1.0, y, .3 + z * .76), (sx * 1.04, y + .1, .3 + z * .76)], .014, hm)
    return fm, hm, lb

def a3(out, only):   # 頭の中の書庫。「ANNIVERSARY」の引き出しが開く
    reset(); fm, hm, lb = cabinets(); D = empty(); D.location = (1.085, 3.5, 1.18); box((0, 0, 0), (.05, .9, .7), fm, D, .015); box((-.035, 0, .1), (.012, .52, .2), lb, D); tube([(-.045, -.1, -.13), (-.085, 0, -.13), (-.045, .1, -.13)], .014, hm, D)
    for a, b in (((.4, 0, -.3), (.8, .8, .02)), ((.4, .42, -.1), (.8, .02, .42)), ((.4, -.42, -.1), (.8, .02, .42)), ((.8, 0, -.1), (.02, .8, .42))): box(a, b, fm, D)
    c = bpy.data.curves.new('txt', 'FONT'); c.body = 'US'; c.size = .19; c.offset = .006; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.materials.append(mat('#16204F', .8)); o = bpy.data.objects.new('txt', c); bpy.context.scene.collection.objects.link(o); o.parent = D; o.location = (-.043, 0, .1); o.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
    tl = light('SPOT', (0, -1.5, 1.7), 900, '#fff0d0', .08, None, (0, 8, 1.2), 56); light('POINT', (0, 11, 2.6), 260, '#4f7dff', .5); light('AREA', (0, 3, 4.2), 110, '#6f8fe0', 3, None, (0, 3, 0))
    # 蛾（何もない引き出しから飛び出す）
    M = empty(); wm = mat('#d8c9a4', .8, 0, .25); wings = [mesh([(0, -.02, 0), (0, .05, 0), (s * .1, .075, 0), (s * .12, 0, 0), (s * .07, -.05, 0)], [(0, 1, 2, 3, 4)], wm, M, False) for s in (1, -1)]; ball((0, 0, 0), (.012, .045, .012), mat('#6d5a3a', .8), M, 12)
    def u(t):
        k = ease(t / 1.15); q = ease((t - 1.55) / .35); D.location.x = 1.085 - .78 * ease((t - .85) / .35)
        cam = vmix(vmix((-.15, -1.6, 1.62), (-.34, 1.9, 1.7), k), (-.12, 2.75, 2.35), q); tgt = vmix(vmix((.1, 4, 1.45), (.75, 3.5, 1.22), k), (.62, 3.5, .95), q); look(cam, tgt, mix(28, 30, k), .03 * math.sin(t * 5) * (1 - q)); tl.location = (cam[0] + .15, cam[1] - .1, cam[2] + .1); tl.rotation_euler = (Vector(tgt) - tl.location).to_track_quat('-Z', 'Y').to_euler()
        f = max(0, t - 1.95); [setattr(w, 'hide_render', t < 1.75) for w in M.children]; M.location = (.62 - .45 * f + .05 * math.sin(f * 17), 3.45 - .25 * f, 1.0 + 1.1 * f + .06 * math.sin(f * 23)); M.rotation_euler = (.6, .3, 2.6 + f)
        for s, w in zip((1, -1), wings): w.rotation_euler = (0, s * (-.2 + 1.0 * math.sin(t * 60)), 0)
    shoot('a3', 84, u, out, only)

def a4(out, only):   # 計算をはじめる。目が泳いで、汗が出る。カメラが近づいて、止まる
    reset(); room(); he = person(SKIN, '#1d1512', '#2d4a7c'); light('AREA', (-.9, -1.5, 1.2), 12, '#ff6a55', .6, None, (0, 0, 1.5))
    for d in he['drop']: d.hide_render = False
    for q in he['pup']: q.scale = (.017, .012, .017)
    def u(t):
        still = t > 2.75; tt = min(t, 2.75); d = [(-.022, .016), (.02, .02), (-.018, -.01), (.022, 0), (0, .02), (0, 0)][min(5, int(tt / .42))]; gaze(he, *d) if not still else gaze(he, 0, 0); brows(he, .024, .22); talk(he, .06 + .05 * math.sin(tt * 40) * (tt > 1.2), .8)
        he['head'].rotation_euler = (.02, .012 * math.sin(tt * 34), .02 * math.sin(tt * 27)); [setattr(q, 'location', (q.location.x, q.location.y, q['z'] - .1 * ((tt * .5 + i * .3) % 1))) for i, q in enumerate(he['drop'])]
        k = ease(tt / 2.7); look((mix(-.2, 0, k), mix(-2.0, -1.2, k), 1.55), (0, 0, mix(1.47, 1.5, k)), 42)
    shoot('a4', 93, u, out, only, 2)

def a5(out, only):   # 叫ぶ
    reset(); room(); he = person(SKIN, '#1d1512', '#2d4a7c'); light('AREA', (0, -2.2, 1.7), 60, '#ffffff', .8, None, (0, 0, 1.5)); he['tongue'].hide_render = False
    for q in he['pup']: q.scale = (.013, .012, .013)
    for e in he['eye']: e.scale = (.078, .05, .08)
    he['lip'].hide_render = True; r = np.random.default_rng(5); S = r.uniform(-1, 1, (90, 3))
    def u(t):
        i = int(t * FPS) % 90; k = min(1, t / .09); s = S[i] * (.022 if t < 1.1 else .01); he['mouth'].location = (0, -.235, -.19); he['mouth'].scale = (.092 * k, .07, .125 * k); he['tongue'].location = (0, -.285, -.26); he['tongue'].scale = (.055 * k, .02, .03 * k); brows(he, .035, .3); gaze(he, 0, 0)
        for x, q in zip((1, -1), he['pup']): q.location = (x * .098, -.283, .03)
        he['head'].rotation_euler = (-.16 * k + s[0], s[1] * 1.5, s[2]); look((s[0] * 1.6, mix(-1.5, -1.02, 1 - (1 - min(1, t / .5)) ** 3), 1.47 + s[1]), (s[2], 0, 1.475), 32, s[2] * 1.8)
    shoot('a5', 39, u, out, only)

if __name__ == '__main__':
    out, names, only = sys.argv[1], sys.argv[2].split(','), ([int(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else None)
    for n in names: globals()[n](out, only)
